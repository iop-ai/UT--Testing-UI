# Git Commands Quick Reference

## Viewing History

### Basic History
```bash
# Simple list of commits
git log

# Compact one-line view
git log --oneline

# Last 5 commits
git log -5

# Visual branch graph
git log --oneline --graph --all
```

### Detailed Views
```bash
# See what changed in each commit
git log -p

# Show files changed in each commit
git log --stat

# Search commits by author
git log --author="Steven"

# Search commits by message
git log --grep="backup"

# Show commits in date range
git log --since="2 days ago"
git log --after="2026-02-01" --before="2026-02-10"
```

## Comparing Versions

```bash
# Compare current files with last commit
git diff

# Compare current files with specific commit
git diff d2acc90

# Compare two commits
git diff d2acc90 c611b91

# See what files changed between commits
git diff --name-only d2acc90 c611b91
```

## Going Back in Time

```bash
# View a file from a specific commit (doesn't change anything)
git show c611b91:app/page.tsx

# See what changed in a specific commit
git show c611b91

# Temporarily go back to an old commit (look around)
git checkout d2acc90
# Return to present
git checkout master

# Undo last commit (keep changes)
git reset --soft HEAD~1

# Undo last commit (discard changes) ⚠️ CAREFUL
git reset --hard HEAD~1
```

## Status & Info

```bash
# What changed since last commit?
git status

# What branch am I on?
git branch

# Show remote repository info
git remote -v

# Show commits not yet pushed to GitHub
git log origin/master..master
```

## Working with GitHub

```bash
# Push commits to GitHub
git push

# Get latest from GitHub
git pull

# See difference between local and GitHub
git fetch
git log master..origin/master  # What's on GitHub that you don't have
git log origin/master..master  # What you have that's not on GitHub
```

## Branches (for later)

```bash
# List all branches
git branch

# Create new branch
git branch feature-name

# Switch to branch
git checkout feature-name

# Create and switch in one command
git checkout -b feature-name

# Merge branch into master
git checkout master
git merge feature-name

# Delete branch
git branch -d feature-name
```

## Useful Aliases (optional shortcuts)

Add these to your git config for shortcuts:
```bash
git config --global alias.st status
git config --global alias.co checkout
git config --global alias.br branch
git config --global alias.ci commit
git config --global alias.last 'log -1 HEAD'
git config --global alias.visual 'log --oneline --graph --all'
```

Then use: `git st` instead of `git status`, etc.
