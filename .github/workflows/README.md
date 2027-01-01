# Docs-Unlocked releases

CI uses Nimba Actions v0.20.1 and Nimba CLI 0.0.1. When upgrading the CLI, update the repository variables `NIMBA_VERSION` and `NIMBA_SHA256` together using the version and SHA-256 from the same release.

For local development, run `nimba init` from the repository root. Choose plan access to inspect flows without running them through MCP. Run `nimba doctor --mcp` to check the connection and `nimba flow info ci_validate_source` to inspect the validation steps.

## Pull requests

If a runner stops during a fix, rerun the failed jobs on the same revision. The repository secret `NIMBA_FIX_CHECKPOINT_KEY` lets a new runner reuse completed model responses for one day. It still validates the correction in a fresh scratch org.

In **Feature Validation**, opening or updating a pull request against `main` starts source validation in a scratch org. The branch must belong to this repository. For human-triggered runs, the author and the person triggering the run need write access. For ready PRs outside the `ci/` branch prefix, Nimba also builds the feature package and tests its installation in a second scratch org. Both jobs run Apex tests and delete their scratch orgs.

When `fix: true` is set in `nimba.yml` and the PR changes only existing Apex implementation classes, the source job can correct a missing Apex identifier and retry the deployment in the same scratch org. If validation passes, the job commits the fix to the PR branch. The next run checks that commit with automatic fixes disabled. GitHub may ask a writer to approve the run.

Nimba updates one PR comment. **Nimba / Validated revision** reports the result after source validation and all enabled package jobs finish.

## Beta releases

A push to `main` starts a build in **Beta Validation** unless the commit skips CI. After the scratch installation, Apex tests and cleanup succeed, the workflow records the verified version and publishes a GitHub prerelease under `beta/<version>`. The run summary includes the installation link, beta run ID and package version ID.

## Reinstallation and promotion

Use **Nimba · Beta revalidation** to repeat the package test. Enter the beta run ID and the `04t` version ID from the same successful run.

To promote that version, run **Nimba · Stable validation and promotion** on `main` with those IDs. The workflow checks the original commit, repeats the installation and tests in **Beta Validation**, and requests promotion in **Promotion Validation**. Configure required reviewers on that environment to pause for approval. A newer commit on `main` requires a new beta.

After approval, Nimba promotes the package and publishes the GitHub release under `release/<version>`. GitHub deployment records track validation, beta builds and promotion. Installing a package in a customer org is a separate manual step.

## Install a promoted release

Set the repository variable `NIMBA_APPROVER_ID` to the GitHub numeric user ID allowed to dispatch installations. Configure each target environment (`sandbox` or `production`) with required reviewers and restrict it to `main`. Set its variables `NIMBA_TARGET_ORG_ID`, `NIMBA_HUB_ID` and `NIMBA_PACKAGE_ID` to the corresponding 18-character IDs. Set its secrets `NIMBA_TARGET_AUTH_URL` and `DEV_HUB_AUTH_URL` to the Salesforce auth URLs.

Run **Nimba · Install the latest promoted package** on `main`. Choose the environment and enter the `04t` ID from the [latest stable release](https://github.com/Nimba-Solutions/Docs-Unlocked/releases/latest). The installer verifies the promotion run, package, version and target org before installation.
