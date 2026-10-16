package tools

// EN: SessionID is the session id shared by the tools service and the usage report of one application graph.
// RU: SessionID - идентификатор сессии, общий для сервиса инструментов и отчета об использовании одного графа приложения.
type SessionID string

// EN: NewSessionID returns a new random session id.
// RU: NewSessionID возвращает новый случайный идентификатор сессии.
func NewSessionID() SessionID { return SessionID(newSessionID()) }

// EN: SessionID returns the default session id of the service.
// RU: SessionID возвращает идентификатор сессии сервиса по умолчанию.
func (s *Service) SessionID() string { return s.sessionID }
