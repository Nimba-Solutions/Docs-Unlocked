# Docs-Unlocked releases

## Pull requests

Opening or updating a same-repository pull request against `main` starts Nimba validation. The PR author and the user who triggers the run need write access. Nimba validates source in one scratch org, builds the feature package in the Dev Hub and installs it in a second scratch org. Both scratch jobs run Apex tests and delete their orgs. Forks and Dependabot runs do not receive the Salesforce credentials.

## Beta releases

Each push to `main` starts a beta build, including workflow-only changes. After the scratch installation, Apex tests and cleanup succeed, the workflow records the verified version and publishes a GitHub prerelease under `beta/<version>`. The run summary includes the installation link, beta run ID and package version ID.

## Reinstallation and promotion

Use **Nimba · Reinstall a tested beta in a scratch org** to repeat the package test. Enter the beta run ID and the `04t` version ID from the same successful run.

To promote that version, run **Nimba · Promote a tested unlocked beta** on `main` with those IDs. The workflow checks the original commit, repeats the installation and tests, and waits for approval in `nimba-promotion`. A newer commit on `main` requires a new beta.

After approval, Nimba promotes the package and publishes the GitHub release under `release/<version>`. Installation into a customer org remains a separate manual operation.
