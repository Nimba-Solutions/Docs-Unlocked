# Docs-Unlocked releases

## Pull requests

In **Feature Validation**, opening or updating a pull request against `main` starts source validation in a scratch org. The branch must belong to this repository. The author and the person triggering the run need write access. For ready PRs outside the `ci/` branch prefix, Nimba also builds the feature package and tests its installation in a second scratch org. Both jobs run Apex tests and delete their scratch orgs.

If source validation fails on a PR that changes only existing Apex classes, Qwen runs on the GitHub runner. Nimba can commit up to three corrections to the PR branch. Each commit starts a new pull request check in a fresh scratch org. If the PR ran a package build, Nimba also builds and tests the corrected package. Review the diff and the status before approving. The repair workflow never merges a PR.

## Beta releases

A push to `main` starts a build in **Beta Validation** unless the commit skips CI. After the scratch installation, Apex tests and cleanup succeed, the workflow records the verified version and publishes a GitHub prerelease under `beta/<version>`. The run summary includes the installation link, beta run ID and package version ID.

## Reinstallation and promotion

Use **Nimba · Reinstall a tested beta in a scratch org** to repeat the package test. Enter the beta run ID and the `04t` version ID from the same successful run.

To promote that version, run **Nimba · Promote a tested unlocked beta** on `main` with those IDs. The workflow checks the original commit, repeats the installation and tests in **Beta Validation**, and waits for approval in `Promotion Validation`. A newer commit on `main` requires a new beta.

After approval, Nimba promotes the package and publishes the GitHub release under `release/<version>`. GitHub deployment records track validation, beta builds and promotion. Installing a package in a customer org is a separate manual step.
