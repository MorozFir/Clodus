# Third-party notices

This file records upstream sources whose text may be adapted throughout the ECC adoption program, including
verification, development workflows, reviews, research and memory, together with their license terms. The existing
verification-loop inventory remains applicable. Contract source: `memory-bank/intents/verification-agents/design.md`
section 5.8; adoption scope: `memory-bank/intents/harness-guards-6d7e2dab/requirements.md` (FR-15).

Licenses and copyright lines for sources 1–7 were read at their pinned commits on 2026-10-05.
The ECC root license at source 8's pinned commit was read on 2026-11-07.

## Rules

### Pinned commits

Each source is pinned to one full commit hash. Adapted text is taken from that commit only, and the license recorded
here is the license of the source at that commit. If an upstream license changes later, the pinned commit governs for
text already adapted; adopting text from a newer commit means re-reading the license at that commit and amending this
file first.

### Amendments

The initial inventory was recorded by bolt `verifier-agents-shared-contract`. A later bolt that adapts a source not listed under
"Sources", takes text from a different commit, or adapts a file not listed under "Adapted files" amends this file
through `bolt-replan` before the adapted file is committed. Proprietary sources listed under "Not used as text" cannot
be added this way.

### Header of adapted files

Every adapted file carries an HTML comment directly after the frontmatter (after the closing `---`), before any other
content. It names the source, the license with the upstream copyright line, and states that the file was modified, as
required by Apache-2.0 section 4(b) and kept for MIT sources as well:

```markdown
---
name: aidlc-example
description: ...
---
<!--
Adapted from: <owner>/<repo> (<repository URL>), commit <full hash>, file <upstream path> (<what was adapted>)
License: <SPDX id>. <upstream copyright line>. Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. <how the text was changed; which parts of the file are original>
-->
```

Use one `Adapted from:` line per source when a file adapts more than one source. A file that only takes ideas and is
written entirely in own words carries no header and is not listed under "Adapted files".

## Sources

### 1. claude-code-security-review

- Repository: https://github.com/anthropics/claude-code-security-review
- Pinned commit: `0c6a49f1fa56a1d472575da86a94dbc1edb78eda` (2026-02-11)
- Upstream paths: `claudecode/prompts.py` (audit prompt, confidence bands, exclusions and precedents),
  `claudecode/findings_filter.py` (hard-exclusion rules), `.claude/commands/security-review.md`
- License: `MIT` (`LICENSE` at the pinned commit)
- Copyright: Copyright (c) 2025 Anthropic
- Planned use: confidence bands of the shared findings format; exclusions and precedents of the security checklist
  skill; parts of the security verifier method (design 5.3).
- Modification: text is rewritten in own words and generalized from security review to every review role; the
  exclusion "user-controlled content in AI system prompts is not a vulnerability" is removed; findings below 0.7
  confidence are reported for triage instead of dropped.

### 2. security-guidance (claude-plugins-official)

- Repository: https://github.com/anthropics/claude-plugins-official (directory `plugins/security-guidance`, v2.0.9)
- Pinned commit: `d182ca456ca09d31d139f7d3818d1d333b103cce` (2026-10-02)
- Upstream paths: `plugins/security-guidance/hooks/review_api.py` (stage 1 investigate, stage 2 refute grounds)
- License: `Apache-2.0` (`plugins/security-guidance/LICENSE` at the pinned commit; no `NOTICE` file in the plugin)
- Copyright: Anthropic (plugin author per `.claude-plugin/plugin.json`; the `LICENSE` file carries no filled-in
  copyright line)
- Planned use: method of the security verifier (entry points and sinks, source-to-sink tracing, sibling-path parity,
  high-miss patterns) (design 5.3).
- Modification: prompt text is restructured into the protocol sections, rewritten for file-based findings
  (`aidlc-findings/v1`) and extended with project-specific categories.

### 3. pr-review-toolkit (claude-plugins-official)

- Repository: https://github.com/anthropics/claude-plugins-official (directory `plugins/pr-review-toolkit`)
- Pinned commit: `d182ca456ca09d31d139f7d3818d1d333b103cce` (2026-10-02)
- Upstream paths: `plugins/pr-review-toolkit/agents/silent-failure-hunter.md`,
  `plugins/pr-review-toolkit/agents/pr-test-analyzer.md`
- License: `Apache-2.0` (`plugins/pr-review-toolkit/LICENSE` at the pinned commit; no `NOTICE` file in the plugin)
- Copyright: Anthropic (plugin author per `.claude-plugin/plugin.json`; the `LICENSE` file carries no filled-in
  copyright line)
- Planned use: silent-failure checks of the edge-case auditor and its taxonomy skill; test oracle checks of the
  functional verifier (design 5.4, 5.5).
- Modification: checks are rewritten in own words, merged with other sources into one taxonomy and bound to the
  findings format and the evidence bar of the protocol.

### 4. code-review (claude-plugins-official)

- Repository: https://github.com/anthropics/claude-plugins-official (directory `plugins/code-review`)
- Pinned commit: `d182ca456ca09d31d139f7d3818d1d333b103cce` (2026-10-02)
- Upstream paths: `plugins/code-review/commands/code-review.md` (false-positive list, scoring rubric)
- License: `Apache-2.0` (`plugins/code-review/LICENSE` at the pinned commit; no `NOTICE` file in the plugin)
- Copyright: Anthropic (plugin author per `.claude-plugin/plugin.json`; the `LICENSE` file carries no filled-in
  copyright line)
- Planned use: do-not-report list of the edge-case taxonomy skill (design 5.5).
- Modification: list items are rewritten in own words and adapted to the bolt scope rules; the multi-pass scoring
  workflow of the command is not used.

This is the Apache-2.0 revision of the command. The newer revision in the `anthropics/claude-code` repository is
listed under "Not used as text".

### 5. bmad-code-review (BMAD-METHOD)

- Repository: https://github.com/bmad-code-org/BMAD-METHOD (directory `skills/bmad-code-review`)
- Pinned commit: `8f2c13dd0e0073cad84168a679e5c553b2fb30b6` (2026-10-04)
- Upstream paths: `skills/bmad-code-review/review-prompts/edge-case-hunter.md`,
  `skills/bmad-code-review/review-prompts/verification-gap.md`, `skills/bmad-code-review/references/claims-check.md`,
  `skills/bmad-code-review/references/deletion-check.md`, `skills/bmad-code-review/step-02-review.md` (intent
  alignment), `skills/bmad-code-review/step-03-triage.md`
- License: `MIT` (`LICENSE` at the pinned commit, including its trademark notice)
- Copyright: Copyright (c) 2025 BMad Code, LLC
- Planned use: path enumeration and deletion check of the edge-case auditor; intent alignment, verification gap and
  claims check of the functional verifier (design 5.4, 5.5).
- Modification: prompts are rewritten in own words into the protocol sections and the findings format. The BMad
  trademarks are not used in names of roles, skills or files.

### 6. spec-kit

- Repository: https://github.com/github/spec-kit
- Pinned commit: `508f7cddadfec3d6a1507c7fbbc3054504a9f9f5` (2026-10-05)
- Upstream paths: `templates/commands/analyze.md`, `templates/commands/checklist.md`
- License: `MIT` (`LICENSE` at the pinned commit)
- Copyright: Copyright GitHub, Inc.
- Planned use: cross-artifact consistency checks of the functional verifier (design 5.4).
- Modification: checks are rewritten in own words for AI-DLC artifacts (stories, design, test plan) and the
  findings format.

### 7. PR-Agent

- Repository: https://github.com/The-PR-Agent/pr-agent
- Pinned commit: `322da88b6aa3add1d764e8fc02b4f24e1755d68e` (2026-10-05)
- Upstream paths: `pr_agent/settings/pr_reviewer_prompts.toml` (ticket compliance)
- License: `MIT` (`LICENSE` at the pinned commit)
- Copyright: Copyright (c) 2026 The PR Agent
- License history: AGPL-3.0 until `fdbcecc8cdd9` (2026-05-20, Apache-2.0), MIT since `d7e94bc27a8a` (2026-07-09).
  The pinned commit is after 2026-07-09, so only MIT applies. Text from commits before `d7e94bc27a8a` is not used.
- Planned use: per-criterion compliance verdicts of the functional verifier (design 5.4).
- Modification: the compliance prompt is rewritten in own words for story acceptance criteria and the `ac_verdicts`
  field of the findings format.

### 8. ECC

- Repository: https://github.com/affaan-m/ECC
- Pinned commit: `b38be6a7f6350964d59328b52f0624e1d1d552d1`
- License: `MIT` (root `LICENSE` at the pinned commit)
- Copyright: Copyright (c) 2026 Affaan Mustafa
- License source: https://github.com/affaan-m/ECC/blob/b38be6a7f6350964d59328b52f0624e1d1d552d1/LICENSE
- Upstream paths: `skills/mcp-dependency-review/SKILL.md` (adapted to
  `.claude/skills/aidlc-mcp-dependency-review/SKILL.md`)
- Planned use: development workflow and skill material across the adoption program. Record each adapted upstream path
  and local destination in the inventory before committing an adaptation, and include the required header.
- Modification: the skill is shortened, rewritten for this repository and extended to compose `build` contexts.
- Community skills: **not adaptable until their upstream license is read** at the pinned source revision.
  The ECC root MIT license does not establish the license of separately sourced `community` material. For each such
  skill, first record its upstream repository, exact commit, applicable license, copyright and required notices;
  material without verified adaptation permission remains unavailable for adaptation.

## Not used as text

The following sources are proprietary. They are NOT used as text: no wording, schema or code is copied or adapted
from them. They contribute ideas only, written in own words.

- `claude-security` plugin v0.12.0 (https://github.com/anthropics/claude-plugins-official, directory
  `plugins/claude-security`): proprietary license that forbids distribution and use to develop non-Anthropic
  products. Ideas used: lens-based adversarial verification with default refute, `predates_change` as a separate
  outcome, snippet anchoring, repository text treated as untrusted data.
- `code-review` revision in the claude-code repository (https://github.com/anthropics/claude-code, directory
  `plugins/code-review`, commit `2bfb629dfaff0c8318047a4beb93cf1dc5b58b18`): `LICENSE.md` states "© Anthropic PBC.
  All rights reserved.". Only the Apache-2.0 revision listed under source 4 may be adapted.
- Commercial services and papers listed in the research (managed code review products, Codex Security, Big Sleep,
  CodeMender, Copilot code review, CodeRabbit, Greptile, Bugbot, Qodo, Semgrep Assistant, Snyk) and the AGPL-3.0
  project Qodo Cover: ideas only.

## Adapted files

| File | Sources | Owner bolt | Status |
|------|---------|------------|--------|
| `.claude/skills/aidlc-findings-format/SKILL.md` | 1 (confidence bands) | verifier-agents-shared-contract | adapted |
| `.claude/agents/aidlc-security-verifier.md` | 1, 2 | verifier-agents-security | adapted |
| `.claude/skills/aidlc-security-checklist/**` | 1, 2 | verifier-agents-security | partial |
| `.claude/skills/aidlc-security-checklist/references/checklist.md` | 1, 2 | verifier-agents-security | adapted |
| `.claude/skills/aidlc-security-checklist/references/exclusions.md` | 1, 2 | verifier-agents-security | adapted |
| `.claude/skills/aidlc-security-checklist/references/high-miss-patterns.md` | 2 | verifier-agents-security | adapted |
| `.claude/skills/aidlc-security-checklist/references/precedents.md` | 1, 2 | verifier-agents-security | adapted |
| `.claude/agents/aidlc-functional-verifier.md` | 3, 5, 6, 7 | verifier-agents-functional-edge | adapted |
| `.claude/agents/aidlc-edge-case-auditor.md` | 3, 4, 5 | verifier-agents-functional-edge | adapted |
| `.claude/skills/aidlc-edge-case-taxonomy/**` | 3, 4, 5 | verifier-agents-functional-edge | partial |
| `.claude/skills/aidlc-edge-case-taxonomy/references/boundary-classes.md` | 5 | verifier-agents-functional-edge | adapted |
| `.claude/skills/aidlc-edge-case-taxonomy/references/do-not-report.md` | 4 | verifier-agents-functional-edge | adapted |
| `.claude/skills/aidlc-edge-case-taxonomy/references/silent-failures.md` | 3 | verifier-agents-functional-edge | adapted |
| `.claude/skills/aidlc-mcp-dependency-review/SKILL.md` | 8 | supply-chain-audit | adapted |

A `partial` row names the sources of a skill as a whole; only its files listed as `adapted` adapt text, the others are
original. Each file listed as `adapted` carries the header described under "Header of adapted files" (source, license, "Modified: yes");
the register was checked against the files on 2026-10-06 by bolt `verifier-agents-calibration`. Written entirely in
own words and therefore not listed: `.claude/skills/aidlc-security-checklist/SKILL.md`,
`.claude/skills/aidlc-edge-case-taxonomy/SKILL.md`, `.claude/skills/aidlc-edge-case-taxonomy/references/property-templates.md`,
`.claude/skills/aidlc-verifier-protocol/**`, the other files of `.claude/skills/aidlc-findings-format/`, and the worker and
refuter role definitions (`aidlc-test-author`, `aidlc-implementer`, `aidlc-finding-refuter`). A file that adapts a
source other than the ones listed in its row requires an amendment (see "Amendments").

## License texts

### MIT License - claude-code-security-review

```text
MIT License

Copyright (c) 2025 Anthropic

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Applies to source 1.

### MIT License - BMAD-METHOD

```text
MIT License

Copyright (c) 2025 BMad Code, LLC

This project incorporates contributions from the open source community.
See [CONTRIBUTORS.md](CONTRIBUTORS.md) for contributor attribution.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

TRADEMARK NOTICE:
BMad™, BMad Method™, and BMad Core™ are trademarks of BMad Code, LLC, covering all
casings and variations (including BMAD, bmad, BMadMethod, BMAD-METHOD, etc.). The use of
these trademarks in this software does not grant any rights to use the trademarks
for any other purpose. See [TRADEMARK.md](TRADEMARK.md) for detailed guidelines.
```

Applies to source 5.

### MIT License - spec-kit

```text
MIT License

Copyright GitHub, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Applies to source 6.

### MIT License - PR-Agent

```text
MIT License

Copyright (c) 2026 The PR Agent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Applies to source 7.

### MIT License - ECC

```text
MIT License

Copyright (c) 2026 Affaan Mustafa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Applies to source 8.

### Apache License 2.0 - claude-plugins-official plugins

Applies to sources 2, 3 and 4. The text is identical in `plugins/security-guidance/LICENSE`,
`plugins/pr-review-toolkit/LICENSE` and `plugins/code-review/LICENSE` at the pinned commit.

```text

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```

### MIT License - ECC

Applies to source 8; community material requires the separate verification described above.

```text
MIT License

Copyright (c) 2026 Affaan Mustafa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
