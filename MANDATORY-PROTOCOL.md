# MANDATORY PROTOCOL - NO EXCEPTIONS

## BEFORE EVERY SINGLE CHANGE

```powershell
.\backup-revision.ps1
```

## RULE #1: BACKUP FIRST
**EVERY.FUCKING.TIME.**

No matter how small the change:
- ❌ NO editing files without backup
- ❌ NO "quick fixes" without backup
- ❌ NO "just one line" without backup
- ❌ NO exceptions

## RULE #2: DOCUMENT EVERYTHING
Update `CHANGELOG.md` with EVERY change.

## RULE #3: COMMIT IMMEDIATELY
After testing, commit immediately with detailed message.

---

## What "EVERY TIME" Means

- ✅ Before editing any .tsx file
- ✅ Before editing any .ts file
- ✅ Before editing any .css file
- ✅ Before editing any .md file
- ✅ Before deleting anything
- ✅ Before refactoring
- ✅ Before "fixing" anything
- ✅ Before adding new features
- ✅ Before updating documentation
- ✅ Before ANY file modification

## The Command (Copy/Paste)

```powershell
cd "C:\Users\steve\OneDrive\Dev\VSCode\ultrasonic-testing-ui"
.\backup-revision.ps1
git status
git log --oneline -3
```

## If I Forget

**STOP IMMEDIATELY.**
- Create backup NOW
- Verify backup exists in `Revisions\`
- Then continue

## Latest Backup

**2026-02-10 03:38:21** ← Just created
- Location: `Revisions\backup_2026-02-10_03-38-21\`
- Git commit: 4a380dc
- Status: ✅ SAFE

## Recovery Points

| Commit | Date | Description |
|--------|------|-------------|
| 4a380dc | 2026-02-10 | Workflow safeguards + backup system |
| 063a42c | 2026-02-10 | UI restructure + CHANGELOG |
| 12093f1 | 2026-02-09 | Pre-audit stable baseline |

---

**This protocol exists because 8 hours of work was lost on 2026-02-10.**

**NEVER AGAIN.**

**BACKUP. EVERY. FUCKING. TIME.**
