package research_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/secretsamples"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: wiringDeps are the parts of the application graph that the wiring tests use.
// RU: wiringDeps - части графа приложения, которые используют тесты связывания.
type wiringDeps struct {
	fx.In

	Router   *router.Router
	Tracker  *ratelimit.Tracker
	Reporter *ratelimit.Reporter
	Service  *tools.Service
	Root     *cobra.Command
}

const wiringConfig = "research:\n  providers: [fake]\n"

// EN: startWiring builds and starts the application graph with one provider double and returns its parts.
// RU: startWiring строит и запускает граф приложения с одним двойником провайдера и возвращает его части.
func startWiring(t *testing.T, handler testutil.Handler) wiringDeps {
	t.Helper()
	var in wiringDeps
	start(t, fx.New(graph(
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("fake", provider.ClassWeb).Do(handler) }),
		fx.Populate(&in),
	)...))
	return in
}

func wiringQuery(text string) provider.Query {
	return provider.Query{Class: provider.ClassWeb, Text: text}
}

// EN: reportRow returns the usage report row of the provider for the session.
// RU: reportRow возвращает строку отчета об использовании провайдера для сессии.
func reportRow(t *testing.T, in wiringDeps, session, id string) ratelimit.ProviderUsage {
	t.Helper()
	report, err := in.Reporter.Report(context.Background(), session)
	require.NoError(t, err)
	for _, row := range report.Providers {
		if row.Provider == id {
			return row
		}
	}
	require.Failf(t, "provider is not in the report", "provider %q in %v", id, report.Providers)
	return ratelimit.ProviderUsage{}
}

// EN: routedFailure routes the query, requires that every provider failed and returns the failure recorded by the router.
// RU: routedFailure маршрутизирует запрос, требует отказа всех провайдеров и возвращает сбой, записанный маршрутизатором.
func routedFailure(t *testing.T, r *router.Router, text string) router.Failure {
	t.Helper()
	_, err := r.Route(context.Background(), wiringQuery(text))
	require.ErrorIs(t, err, router.ErrAllFailed)
	var failed *router.AllFailedError
	require.True(t, errors.As(err, &failed))
	require.Len(t, failed.Failures, 1)
	return failed.Failures[0]
}

// EN: A failed attempt (error, timeout, empty answer, HTTP 429, quota answer) shows the reason that the router recorded and
// EN: the UTC time of the attempt as the last failure of the provider in the usage report.
// RU: Неудачная попытка (ошибка, таймаут, пустой ответ, HTTP 429, ответ о квоте) показывается в отчете об использовании как
// RU: последний сбой провайдера с причиной, записанной маршрутизатором, и временем попытки в UTC.
func TestWiring_ProviderFailureReasonIsLastFailureInUsageReport(t *testing.T) {
	cases := []struct {
		name    string
		handler testutil.Handler
		want    string
	}{
		{"error", testutil.Fail(errors.New("backend down")), router.ReasonError},
		{"timeout", testutil.Fail(context.DeadlineExceeded), router.ReasonTimeout},
		{"empty", testutil.Empty(), router.ReasonEmpty},
		{"http 429", testutil.Fail(provider.ErrRateLimited), router.ReasonRateLimited},
		{"quota answer", testutil.Fail(provider.ErrQuotaExhausted), router.ReasonQuotaExhausted},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			inTempDir(t, wiringConfig)
			in := startWiring(t, tc.handler)
			before := time.Now().UTC().Add(-time.Second)

			failure := routedFailure(t, in.Router, "q")

			after := time.Now().UTC().Add(time.Second)
			require.Equal(t, tc.want, failure.Reason, "the router records the reason of the attempt")
			last := reportRow(t, in, in.Tracker.SessionID(), "fake").LastFailure
			require.NotNil(t, last, "the usage report shows the failure")
			assert.Equal(t, failure.Reason, last.Reason)
			assert.False(t, last.At.Before(before) || last.At.After(after), "the time of the attempt: %v", last.At)
			assert.Equal(t, time.UTC, last.At.Location())
		})
	}
}

// EN: A successful attempt after a failure leaves the last failure in the report.
// RU: Успешная попытка после сбоя оставляет последний сбой в отчете.
func TestWiring_SuccessDoesNotClearLastFailure(t *testing.T) {
	inTempDir(t, wiringConfig)
	var calls atomic.Int32
	in := startWiring(t, func(ctx context.Context, q provider.Query) (provider.Response, error) {
		if calls.Add(1) == 1 {
			return provider.Response{}, errors.New("backend down")
		}
		return testutil.Succeed("fake", 1)(ctx, q)
	})
	failure := routedFailure(t, in.Router, "first")

	res, err := in.Router.Route(context.Background(), wiringQuery("second"))

	require.NoError(t, err)
	require.Equal(t, "fake", res.ServedBy)
	row := reportRow(t, in, in.Tracker.SessionID(), "fake")
	require.NotNil(t, row.LastFailure, "a success does not clear the failure")
	assert.Equal(t, failure.Reason, row.LastFailure.Reason)
	assert.Equal(t, 2, row.RequestsToday)
}

// EN: A rejection of the guard shows the reason of the guard (the rule class, without the matched text), not the generic
// EN: rejected reason, as the last failure of the provider.
// RU: Отказ охранника показывается как последний сбой провайдера с причиной охранника (класс правила, без найденного
// RU: текста), а не общей причиной rejected.
func TestWiring_GuardRejectionReasonIsLastFailure(t *testing.T) {
	secret := secretsamples.Values()[2]
	inTempDir(t, wiringConfig)
	in := startWiring(t, testutil.Succeed("fake", 1))

	failure := routedFailure(t, in.Router, "why does "+secret+" fail")

	require.True(t, strings.HasPrefix(failure.Reason, "secret-detected"), "the router records the reason of the guard: %q", failure.Reason)
	last := reportRow(t, in, in.Tracker.SessionID(), "fake").LastFailure
	require.NotNil(t, last)
	assert.Equal(t, failure.Reason, last.Reason)
	assert.NotEqual(t, router.ReasonRejected, last.Reason)
	assert.NotContains(t, last.Reason, secret)
}

// EN: Attempts that the guard rejects consume no rate slot and no quota: with a quota of one request, a clean query after
// EN: three rejected ones is still served and counted once.
// RU: Попытки, отклоненные охранником, не расходуют ни слот частоты, ни квоту: при квоте в один запрос чистый запрос после
// RU: трех отклоненных все равно обслуживается и учитывается один раз.
func TestWiring_GuardRejectionConsumesNoQuota(t *testing.T) {
	secret := secretsamples.Values()[2]
	inTempDir(t, "research:\n  providers: [fake]\n  limits:\n    fake:\n      rate: 1\n      interval_seconds: 3600\n      quota: 1\n")
	in := startWiring(t, testutil.Succeed("fake", 1))
	var rejected router.Failure
	for range 3 {
		rejected = routedFailure(t, in.Router, "leak "+secret)
	}

	res, err := in.Router.Route(context.Background(), wiringQuery("clean query"))

	require.NoError(t, err, "the only slot and the only request of the quota are still free")
	assert.Equal(t, "fake", res.ServedBy)
	row := reportRow(t, in, in.Tracker.SessionID(), "fake")
	assert.Equal(t, 1, row.RequestsToday)
	assert.Equal(t, 1, row.RequestsSession)
	require.NotNil(t, row.LastFailure)
	assert.Equal(t, rejected.Reason, row.LastFailure.Reason, "the guard reason stays the last failure")
}

// EN: runUsageReport runs `research usage --json` on the root command and decodes the report.
// RU: runUsageReport выполняет `research usage --json` на корневой команде и декодирует отчет.
func runUsageReport(t *testing.T, root *cobra.Command, args ...string) ratelimit.Report {
	t.Helper()
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs(append([]string{"research", "usage", "--json"}, args...))
	require.NoError(t, root.ExecuteContext(context.Background()), errOut.String())
	var report ratelimit.Report
	require.NoError(t, json.Unmarshal(out.Bytes(), &report))
	return report
}

// EN: `research usage --session <id>` with the id of the service of one graph, run in another graph over the same state.db,
// EN: reports the admitted attempts of that session and names it; without --session the session of the process is used.
// RU: `research usage --session <id>` с идентификатором сервиса одного графа, выполненный в другом графе над той же state.db,
// RU: сообщает допущенные попытки этой сессии и называет ее; без --session используется сессия процесса.
func TestWiring_UsageSessionFlagReportsRequestsOfServiceSession(t *testing.T) {
	inTempDir(t, wiringConfig)
	first := startWiring(t, testutil.Succeed("fake", 1))
	for _, text := range []string{"one", "two", "three"} {
		_, err := first.Router.Route(context.Background(), wiringQuery(text))
		require.NoError(t, err)
	}
	session := first.Service.SessionID()
	require.NotEmpty(t, session)
	require.Equal(t, session, first.Tracker.SessionID())
	second := startWiring(t, testutil.Succeed("fake", 1))
	require.NotEqual(t, session, second.Service.SessionID(), "a graph is a session")

	byFlag := runUsageReport(t, second.Root, "--session", session)
	byDefault := runUsageReport(t, second.Root)

	assert.Equal(t, session, byFlag.Session)
	flagged := reportRow(t, second, session, "fake")
	assert.Equal(t, 3, flagged.RequestsSession)
	var found bool
	for _, row := range byFlag.Providers {
		if row.Provider == "fake" {
			found = true
			assert.Equal(t, 3, row.RequestsSession)
			assert.Equal(t, 3, row.RequestsToday)
		}
	}
	assert.True(t, found, "the provider is in the report")
	assert.Equal(t, second.Service.SessionID(), byDefault.Session, "the default is the session of the running process")
	for _, row := range byDefault.Providers {
		if row.Provider == "fake" {
			assert.Equal(t, 0, row.RequestsSession)
		}
	}
}
