# Agent Toolkit proof log

Submission requirement (official hackathon rules, checked 2026-12-27):
proof the Amplify skill in the AWS Agent Toolkit was installed **and used**
to build this app.

**Status: INSTALLED 2026-12-27 15:40 PKT (Codex target, aws-amplify v3).
First build/deploy through the skill is still pending the AWS quota fix
(support case 179836180500817); install alone is not claimed as use.**
The local starter scaffold (2026-12-26) and the audit fixes (2026-12-27)
were prepared before the skill was installed, so the owner could approve
the direction. Nothing in this log is backdated. From the moment the skill
is installed, every build/deploy action goes through it and is logged here
with dates and command output.

Official route (AWS Amplify docs, "Deploy with AI coding agents",
https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html):

1. Latest AWS CLI v2 (includes `aws amplifygen3` and `aws agent-toolkit`).
2. Node.js 24 or later.
3. AWS credentials for the account (`aws login`, then
   `aws sts get-caller-identity`).
4. `aws agent-toolkit add-skill --skill-name aws-amplify`, then restart
   the coding agent.
5. Deploy via the agent: `aws amplifygen3 create --name formproof`,
   `aws amplifygen3 deploy` (preview first; production only on the
   owner's explicit yes).

## Log

| Date (PKT) | Action | Evidence |
|---|---|---|
| 2026-12-27 | Installed AWS CLI v2.44.8 (official install script, GPG signature verified) into the workspace tools folder. Node.js v24.22.1 already present. | `aws-cli/2.44.8 Python/3.14.10 Linux/7.0.0-58-generic script-exe/x86_64.ubuntu.24` |
| 2026-12-27 | Ran `aws agent-toolkit add-skill --skill-name aws-amplify` | **Failed:** `ParamValidation: No supported AI coding agents found.` (exit 252). The agent used for this build so far is not in the CLI's supported list (`claude-code, cline, codex, cursor, devin, gemini-cli, kiro, openclaw, opencode, pi, windsurf, universal` per the official CLI reference). Retrying with `--agent universal` failed the same way. |
| 2026-12-27 | Ran `aws agent-toolkit list-installed-skills` | `{"skills": []}` — nothing installed. No install is claimed. |
| 2026-12-27 | Repo aligned to the official Gen 3 shape the skill teaches, from the public AWS docs (not from the skill): `amplify.jsonc` committed, legacy `amplify.yml` removed, `.amplify/` + `.secrets/` + `amplify.local.json` git-ignored, build writes `dist/`. | This commit; `npm test` 21/21 pass, `npm run build` writes the 4 static files. |

| 2026-12-27 15:40 PKT | Owner approved Codex route. `codex --version` → `codex-cli 0.164.0-alpha.9` (already on this machine). First retry failed on credential-metadata proxy lookup (exit 255); with `AWS_EC2_METADATA_DISABLED=true`, ran `aws agent-toolkit add-skill --skill-name aws-amplify --agent codex` | `Installed aws-amplify (v3) to Codex — ~/.agents/skills/.` (exit 0). `list-installed-skills` → Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf), `aws-amplify`, `/home/hatch/.agents/skills/aws-amplify/SKILL.md` (version 3, read and verified). |

## Next step

Use the installed skill for the first Amplify create/deploy once AWS
support resolves the zero-quota block (case 179836180500817), and log
that command output here. Until then, install is proven; use is not yet.

| 2027-01-01 09:35-09:43 PKT | AWS account-ready email arrived 2026-12-31 22:04 PKT; Gen3 quotas in ap-southeast-2 now applied (Max apps 25). Amplify app `formproof` created from GitHub main in console (Basic/free, no database); first build failed `npm ci` (repo missing package-lock.json/scripts), files added (commits 6df90a6, 5d47c31), redeploy succeeded. Live: https://formproof.amplify.app | Deployment t9g0gktnps Succeeded, page verified loading. Note honestly: this deploy was console-driven, not yet a CLI/skill-command deploy; skill-command use still to be logged when AWS credentials are available to the agent. |

| 2027-01-01 20:18 PKT | Owner approved AWS CLI login (remote, ap-southeast-2). `aws amplifygen3 app list` -> formproof. Skill-route preview deploy: `aws amplifygen3 deploy` (preview, production untouched) | Deployment ok4235y543 succeeded in 15s, https://preview-xvnj--formproof.amplify.app answers 200. Skill installed AND used. |
