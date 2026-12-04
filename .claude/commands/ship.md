# /ship

Prepare and deploy the current changes.

## Steps

1. **Update README** — Review `git diff HEAD` and `git status`. Update `README.md` to reflect any new features, changed behaviour, new env vars, new API endpoints, or new test coverage. Skip if there are no user-facing changes.

2. **Update tests** — Review the diff again. Add or update tests in `frontend/src/__tests__/` to cover any new or changed logic. Run `cd frontend && npm test` to confirm the suite passes. If tests fail, fix the code or the tests (whichever is wrong) and re-run until green.

3. **Commit** — Stage all changed files (`git add -A`) and commit with a concise imperative message describing what changed. End the commit message with:
   ```
   Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
   ```

4. **Push** — `git push`

5. **Deploy** — `fly deploy --app flowshift-cdl`

Report the deployed URL when done.
