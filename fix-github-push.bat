@echo off
cd /d "%~dp0"
set "LOG=%~dp0github-fix.log"
set FILTER_BRANCH_SQUELCH_WARNING=1
echo Removing old .aab/.apk bundles from git history, then pushing... (takes a few minutes)
(
echo === backup branch
git branch -f backup-before-github-cleanup master
echo === rewrite history without .aab/.apk
git filter-branch -f --index-filter "git rm --cached --ignore-unmatch -q -- '*.aab' '*.apk'" -- master
echo === filter exit code %ERRORLEVEL%
echo === check: any .aab left in history? (should be empty)
git log master --all-match --name-only --pretty=format: -- "*.aab" "*.apk"
echo === push
git push -u app master
echo === push exit code %ERRORLEVEL%
git log --oneline -3
git status --short
) > "%LOG%" 2>&1
type "%LOG%"
echo.
echo Finished. You can close this window.
pause
