# Quick Start - Copy/Paste Commands

## Before ANY Code Changes

```powershell
# Run this first - creates timestamped backup
.\backup-revision.ps1

# Check what you have
git status
git log --oneline -5
```

## After Making Changes

```bash
# 1. Update CHANGELOG.md manually (add your changes to [Unreleased])

# 2. Test the build
pnpm build

# 3. Commit everything
git add .
git commit -m "Brief description

- Change 1
- Change 2

Files: app/thickness/page.tsx (+X lines)

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>"
```

## Emergency: Undo Everything

```bash
# See recent commits
git log --oneline -10

# Go back to last commit (DESTRUCTIVE - loses changes)
git reset --hard HEAD~1

# Go back to specific commit
git reset --hard 063a42c
```

## Emergency: Restore from Backup

```powershell
# List backups
dir Revisions\ | Sort-Object Name -Descending

# Copy from backup (replace 2026-02-10_07-30-00 with your backup)
Copy-Item "Revisions\backup_2026-02-10_07-30-00\*" -Destination . -Recurse -Force -Exclude @('.git', 'node_modules', '.next', 'Revisions')
```

## Create Backup (DO THIS OFTEN!)

```powershell
.\backup-revision.ps1
# Creates: Revisions/backup_YYYY-MM-DD_HH-mm-ss/
```

## Safe Commits Reference

**Your last safe commit:** `063a42c` (2026-02-10 ~7:00 AM)
```
UI restructure: 4-column info panels + K-Value + Info dialogs + CHANGELOG
```

**Previous safe commit:** `12093f1` (2026-02-09 8:58 PM)
```
Pre-audit baseline - stable working version
```

## File Locations

- **Backups**: `Revisions\backup_YYYY-MM-DD_HH-mm-ss\`
- **Backup script**: `backup-revision.ps1`
- **Change log**: `CHANGELOG.md` ← **UPDATE THIS EVERY TIME**
- **Project docs**: `CLAUDE.md`
- **This guide**: `WORKFLOW-SAFEGUARDS.md` (detailed version)

## What to Do Right Now

1. **Create a backup immediately**:
   ```powershell
   .\backup-revision.ps1
   ```

2. **Verify your commit is saved**:
   ```bash
   git log --oneline -3
   # Should see: 063a42c UI restructure...
   ```

3. **Before next change session**:
   ```powershell
   .\backup-revision.ps1
   git status
   ```

## Remember

- **BACKUP** before changes: `.\backup-revision.ps1`
- **DOCUMENT** changes: Edit `CHANGELOG.md`
- **COMMIT** after testing: `git add . && git commit -m "..."`
- **TEST** before commit: `pnpm build`

---

**Created: 2026-02-10 after 8-hour work loss incident**
**Next backup due: Before your next code change**
