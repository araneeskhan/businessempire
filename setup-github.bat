@echo off
cd /d "%~dp0"
set "LOG=%~dp0github-setup.log"
echo Pushing Business Empire to the private GitHub repo... (a GitHub sign-in window may pop up)
(
echo === git version
git --version
echo === branch
git branch --show-current
echo === status before
git status --short
echo === tracked sensitive files check (should be empty)
git ls-files | findstr /i "google-service-account .env .jks .keystore settings.local.json credentials.json"
echo === untrack per-machine files
git rm --cached --ignore-unmatch .claude/settings.local.json
echo === commit
git add -A
git commit -m "Snapshot before moving source to private GitHub repo"
echo === remotes
git remote remove app 2>nul
git remote add app https://github.com/araneeskhan/businessempire-app.git
git remote -v
echo === push
git push -u app HEAD:master
echo === push exit code %ERRORLEVEL%
git log --oneline -3
echo === largest tracked files
git ls-files -s | find /c /v ""
) > "%LOG%" 2>&1
echo.
echo Finished. Results saved to github-setup.log. You can close this window.
pause
