# Revert Instructions for Info Panels Bar

## Problem
The info panels bar was simplified to use a dropdown, removing individual fields with Info dialogs.

## Solution: Revert to Previous Version

### Option 1: Revert to specific commit (recommended)
```bash
# View commits to find the right one
git log --oneline --all -20

# Revert to commit BEFORE the probe dropdown was added
# According to CLAUDE.md, commit 110efee added collapsible panels
# You want the version BEFORE the cleanup started
git checkout 12093f1  # This is the pre-audit baseline mentioned in CLAUDE.md

# Or create a new branch from that commit
git checkout -b restore-info-panels 12093f1
```

### Option 2: View the old version without committing
```bash
# Just look at the old file
git show 12093f1:app/thickness/page.tsx > old-thickness-page.tsx

# Then manually copy the info panels section back
```

### Option 3: Revert recent commits
```bash
# See recent commits
git log --oneline -10

# Revert the commits that removed the fields
# (You'll need to identify which commits to revert)
git revert <commit-hash>
```

## What the old version had:

**PROBE Panel Fields (with Info dialogs):**
1. Wave Mode — "Long" badge with Info dialog explaining longitudinal vs shear waves
2. Type — DUAL/SE badge with Info dialog about dual element vs single element
3. Frequency — MHz display with Info dialog about frequency effects
4. Size — Element size with Info dialog about beam characteristics
5. Classification — Narrowband/Medium/Broadband with Info dialog
6. Bandwidth — Percentage with Info dialog about pulse duration
7. Dead Zone — Calculated value with Info dialog about near-surface detection

**MATERIAL Panel Fields:**
- Material name, velocity, thickness, coating toggle

Each field had an Info (ℹ️) icon button that opened a detailed Dialog with:
- Formulas
- Technical explanations
- Practical implications
- Guidelines for selection
- Current calculation display

## After Reverting

Once you revert, you may want to:
1. Keep the transducer preset dropdown as an alternative selection method
2. Keep the global units system (don't revert that part)
3. Cherry-pick specific features you want to preserve
