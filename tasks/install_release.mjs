import assert from 'node:assert/strict'
import { appendFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const versionId = /^04t[a-zA-Z0-9]{15}$/
const sha = /^[a-f0-9]{40}$/
const tooling = { tooling: true }

async function github(path) {
  const { GH_TOKEN, GITHUB_REPOSITORY } = process.env
  const response = await fetch('https://api.github.com/repos/' + GITHUB_REPOSITORY + '/' + path, {
    headers: { Authorization: 'Bearer ' + GH_TOKEN }, redirect: 'error'
  })
  if (!response.ok) throw new Error('GitHub release verification failed (' + response.status + ')')
  return response.json()
}

export async function verifyRelease({ VERSION, GITHUB_SHA, GITHUB_REPOSITORY }, get = github) {
  assert.match(VERSION, versionId)
  assert.match(GITHUB_SHA, sha)
  const { tag_name: tag, draft, prerelease, body } = await get('releases/latest')
  assert.ok(draft === false && prerelease === false, 'Expected a stable release')
  assert.match(tag, /^release\/\d+\.\d+\.\d+\.\d+$/)
  const number = tag.slice('release/'.length)
  const url = 'https://login.salesforce.com/packaging/installPackage.apexp?p0=' + VERSION
  const lines = body.split(/\r?\n/)
  assert.ok(lines.some(line => line === url || line.endsWith('](' + url + ')')), 'Version does not match the latest release')
  const { sha: commit } = await get('commits/' + tag)
  assert.match(commit, sha)
  const comparison = await get('compare/' + commit + '...' + GITHUB_SHA)
  assert.ok(['ahead', 'identical'].includes(comparison.status), 'The release commit must be on main')

  const prefix = '[View the Salesforce workflow run](https://github.com/' + GITHUB_REPOSITORY + '/actions/runs/'
  const links = lines.filter(line => line.startsWith(prefix) && line.endsWith(')'))
  assert.equal(links.length, 1, 'Expected one promotion run link')
  const id = links[0].slice(prefix.length, -1)
  assert.match(id, /^[1-9]\d*$/)
  const run = await get('actions/runs/' + id)
  assert.ok(run.path === '.github/workflows/nimba-promote.yml' && run.event === 'workflow_dispatch' &&
    run.head_repository.full_name === GITHUB_REPOSITORY && run.head_branch === 'main' &&
    run.head_sha === commit && run.conclusion === 'success', 'Unverified promotion run')
  return { number, commit }
}

async function verifyPackage(hub, { VERSION, NUMBER, PACKAGE, HUB }) {
  assert.equal(hub.identity.orgId, HUB, 'Unexpected Dev Hub')
  assert.match(PACKAGE, /^0Ho[a-zA-Z0-9]{15}$/)
  assert.match(VERSION, versionId)
  const rows = await hub.query(
    "SELECT MajorVersion, MinorVersion, PatchVersion, BuildNumber FROM Package2Version " +
    "WHERE IsReleased = true AND Package2Id = '" + PACKAGE + "' AND SubscriberPackageVersionId = '" + VERSION + "'", tooling)
  assert.equal(rows.length, 1, 'Expected one promoted version of the approved package')
  const row = rows[0]
  assert.equal([row.MajorVersion, row.MinorVersion, row.PatchVersion, row.BuildNumber].join('.'), NUMBER)
  const [subscriber] = await hub.query("SELECT Dependencies FROM SubscriberPackageVersion WHERE Id = '" + VERSION + "'", tooling)
  if (subscriber.Dependencies === null) return []
  return subscriber.Dependencies.ids.map(({ subscriberPackageVersionId: version_id }) => {
    assert.match(version_id, versionId)
    return { version_id }
  })
}

export async function installRelease(env, { Org, Project }) {
  const { TARGET, KIND, HUB, VERSION } = env
  assert.match(TARGET, /^00D[a-zA-Z0-9]{15}$/)
  assert.ok(['production', 'sandbox'].includes(KIND) && TARGET !== HUB, 'Invalid installation target')
  const dependencies = await verifyPackage(await Org.connect('devhub'), env)
  const project = await Project.load()
  assert.equal(project.orgs.isScratch('target'), false)
  assert.equal(project.config.tasks.install_managed.class_path, 'nimba.InstallPackage')
  assert.equal(project.config.tasks.update_dependencies.class_path, 'nimba.UpdateDependencies')
  const approved = org => org.orgId === TARGET && org.kind === KIND
  const check = org => assert.ok(approved(org), 'Unexpected installation target')
  const result = await project.runFlow('install_prod', {
    update_dependencies: { dependencies, packages_only: true },
    install_managed: { version: VERSION }
  }, {
    org: 'target',
    confirm: async org => approved(org),
    guards: [{
      name: 'approved-target', order: 5,
      appliesTo: request => request.writes,
      async before({ org }) { check(org) }
    }],
    progress: {
      connected: (_, org) => check(org),
      async beforeStep(step) { console.log('Running ' + step.name) }
    }
  })
  if (!result.success) throw result.error ?? new Error('Installation or configuration failed')
}

if (import.meta.main) {
  if (process.argv[2] === 'verify') {
    const { number, commit } = await verifyRelease(process.env)
    await appendFile(process.env.GITHUB_OUTPUT, 'number=' + number + '\nsha=' + commit + '\n')
  } else {
    assert.equal(process.argv[2], 'install')
    await installRelease(process.env, createRequire(process.env.NIMBA_CLI)('nimba'))
  }
}
