# Workflow Safeguards - MANDATORY BEFORE ANY CHANGES

## Quick Reference

**BEFORE making ANY changes, run these commands:**

```powershell
# 1. Create timestamped backup
.\backup-revision.ps1

# 2. Check current git status
git status

# 3. Create a commit checkpoint (if you have uncommitted work)
git add .
git commit -m "Checkpoint before [description of next change]"
```

**AFTER making changes:**

```bash
# 1. Update CHANGELOG.md
# (Document what you changed under [Unreleased])

# 2. Test the build
pnpm build

# 3. Commit with detailed message
git add .
git commit -m "Type: Brief description

- Change 1
- Change 2

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>"
```

## The 3-Step Safeguard Protocol

### Step 1: Backup (ALWAYS)

```powershell
.\backup-revision.ps1
```

This creates `Revisions/backup_YYYY-MM-DD_HH-mm-ss/` with:
- Full copy of all source files
- Git branch and commit info
- BACKUP_INFO.txt with timestamp

**When to run:**
- Before any code changes
- Before major refactoring
- After completing a feature (preserve working state)
- End of each work session

### Step 2: Document (REQUIRED)

Edit `CHANGELOG.md` - add to `[Unreleased]` section:

```markdown
### Added
- New feature description
- New file: path/to/file.tsx

### Changed
- Modified behavior of X
- Updated Y from Z to W

### Fixed
- Bug in component A
- Error when condition B
```

### Step 3: Commit (MANDATORY)

```bash
git add .
git commit -m "Descriptive commit message

- Detailed change list
- Files affected
- Line counts if significant

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>"
```

**Commit message format:**
```
Type: Brief summary (under 72 chars)

Detailed description:
- What changed
- Why it changed
- Impact on other components

Files modified:
- app/thickness/page.tsx (+123 -45 lines)
- components/new.tsx (new file, 234 lines)

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>
```

## Emergency Recovery

### If Changes Break Everything

**Option 1: Revert to last commit**

```bash
# See recent commits
git log --oneline -10

# Undo changes, keep files staged
git reset --soft HEAD~1

# Undo changes, discard files
git reset --hard HEAD~1

# Revert to specific commit
git reset --hard <commit-hash>
```

**Option 2: Restore from backup**

```powershell
# List available backups
Get-ChildItem Revisions\ | Sort-Object Name -Descending

# Copy from most recent backup
$latest = Get-ChildItem Revisions\ | Sort-Object Name -Descending | Select-Object -First 1
Copy-Item "$($latest.FullName)\*" -Destination . -Recurse -Force
```

**Option 3: Stash and test**

```bash
# Stash current changes
git stash push -m "Experimental changes before revert"

# Test without changes
pnpm dev

# Restore if needed
git stash pop

# Or discard if broken
git stash drop
```

## Git Workflow Best Practices

### Daily Workflow

```bash
# Morning: Check status
git status
git log --oneline -5

# Before starting work: Create backup
.\backup-revision.ps1

# During work: Commit frequently
git add <files>
git commit -m "Description"

# End of day: Create backup + push
.\backup-revision.ps1
git push origin master
```

### Feature Development

```bash
# Create feature branch
git checkout -b feature/description

# Make changes, commit frequently
git add .
git commit -m "Feature: description"

# When done, merge to master
git checkout master
git merge feature/description

# Tag stable version
git tag -a v0.2.0 -m "Added feature X"
```

### Code Review Checklist

Before committing, verify:

- [ ] CHANGELOG.md updated
- [ ] `pnpm build` succeeds with no errors
- [ ] No console errors in browser (F12 dev tools)
- [ ] Changes tested in both light and dark themes
- [ ] Units-aware displays work (imperial/metric)
- [ ] Git commit message is descriptive
- [ ] Backup created before starting

## Backup Management

### Automatic Cleanup (optional)

```powershell
# Keep only last 10 backups
Get-ChildItem Revisions\ |
  Sort-Object Name -Descending |
  Select-Object -Skip 10 |
  Remove-Item -Recurse -Force
```

### Backup Archive (optional)

```powershell
# Create ZIP of specific backup
$backup = "Revisions\backup_2026-02-10_07-00-00"
Compress-Archive -Path $backup -DestinationPath "$backup.zip" -Force
```

## Current Commit History

**Latest commit:** 063a42c
```
UI restructure: 4-column info panels + K-Value + Info dialogs + CHANGELOG
- Created CHANGELOG.md for tracking all future changes
- Added info panels bar with 4 expandable columns
- K-Value beam spread customization
- Educational Info dialogs
- +976 insertions, -35 deletions
```

**Safe revert point:** 12093f1
```
Pre-audit baseline - stable working version (2026-02-09 8:58 PM)
```

## Key Files to Track

**Always commit together:**
- `CHANGELOG.md` - Change log
- `CLAUDE.md` - Project documentation
- `app/thickness/page.tsx` - Main implementation
- Any new components or libs

**Never commit:**
- `node_modules/`
- `.next/`
- `*.log`
- `Revisions/` (backups are local only)

## When Things Go Wrong

### Symptoms of Bad State

- Parsing errors in build output
- Runtime errors in browser console
- Duplicate components rendering
- Missing state variables
- TypeScript errors (even with ignoreBuildErrors)

### Recovery Steps

1. **Stop and assess** - Don't make more changes
2. **Check git status** - See what files changed
3. **Review recent commits** - Find last known good state
4. **Revert or restore** - Use git reset or backup restore
5. **Document the issue** - Update CHANGELOG.md with "### Reverted" section

### Get Help

If unsure, ask Claude to:
```
"Review the last 5 commits and help me revert to the last stable version"
"Compare current file with backup_YYYY-MM-DD_HH-mm-ss version"
"Check CHANGELOG.md and identify what might have broken"
```

## Summary

**THREE MANDATORY STEPS:**

1. **BACKUP** - `.\backup-revision.ps1` (BEFORE changes)
2. **DOCUMENT** - Update `CHANGELOG.md` (DURING/AFTER changes)
3. **COMMIT** - `git commit` with details (AFTER testing)

**NEVER:**
- Make changes without backup
- Skip CHANGELOG.md updates
- Commit without testing build
- Use `git reset --hard` without checking backups

**ALWAYS:**
- Create backup before starting work
- Document changes as you make them
- Commit small, focused changes
- Test before committing
- Keep backups for at least 7 days

---

**This workflow was created after losing 8 hours of work on 2026-02-10. Follow it religiously.**
