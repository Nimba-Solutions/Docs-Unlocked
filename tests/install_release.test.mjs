import assert from 'node:assert/strict'
import test from 'node:test'
import { installRelease, verifyRelease } from '../tasks/install_release.mjs'

const env = {
  GITHUB_SHA: 'a'.repeat(40), GITHUB_REPOSITORY: 'owner/repo', VERSION: '04t' + 'V'.repeat(15),
  HUB: '00D' + 'H'.repeat(15), TARGET: '00D' + 'T'.repeat(15), PACKAGE: '0Ho' + 'P'.repeat(15),
  KIND: 'sandbox', NUMBER: '1.2.3.4'
}
const dependency = '04t' + 'D'.repeat(15)
const commit = 'b'.repeat(40)
const url = 'https://login.salesforce.com/packaging/installPackage.apexp?p0=' + env.VERSION
const link = '[View the Salesforce workflow run](https://github.com/owner/repo/actions/runs/45)'

function github({ release, run, id = commit, status = 'ahead' } = {}) {
  const latest = { body: '[Install](' + url + ')\n' + link, tag_name: 'release/1.2.3.4', draft: false, prerelease: false, ...release }
  const data = {
    'releases/latest': latest,
    ['commits/' + latest.tag_name]: { sha: id },
    ['compare/' + id + '...' + env.GITHUB_SHA]: { status },
    'actions/runs/45': { head_sha: commit, event: 'workflow_dispatch', conclusion: 'success',
      path: '.github/workflows/nimba-promote.yml', head_branch: 'main', head_repository: { full_name: 'owner/repo' }, ...run }
  }
  return async path => data[path]
}

test('a promoted package uses its tested commit', async () => {
  assert.deepEqual(await verifyRelease(env, github()), { number: env.NUMBER, commit })
})

test('reject draft, beta, wrong ID, unrelated branch and unverified promotion before checkout', async () => {
  for (const opts of [
    { release: { draft: true } }, { release: { prerelease: true } }, { release: { body: url + 'x\n' + link } },
    { status: 'diverged' }, { run: { head_sha: env.GITHUB_SHA } }, { run: { path: '.github/workflows/nimba-beta.yml' } },
    { run: { head_branch: 'feature/change' } }, { run: { conclusion: 'failure' } }, { run: { event: 'pull_request' } }
  ]) await assert.rejects(verifyRelease(env, github(opts)))
})

function runtime(runFlow, promoted = true) {
  const hub = {
    identity: { orgId: env.HUB },
    async query(soql, { tooling }) {
      assert.equal(tooling, true)
      assert.ok(soql.includes(env.VERSION))
      if (soql.includes('SubscriberPackageVersion WHERE')) return [{ Dependencies: { ids: [{ subscriberPackageVersionId: dependency }] } }]
      assert.ok(soql.includes('IsReleased = true') && soql.includes(env.PACKAGE))
      return promoted ? [{ MajorVersion: 1, MinorVersion: 2, PatchVersion: 3, BuildNumber: 4 }] : []
    }
  }
  const tasks = { install_managed: { class_path: 'nimba.InstallPackage' }, update_dependencies: { class_path: 'nimba.UpdateDependencies' } }
  return {
    Org: { connect: async alias => { assert.equal(alias, 'devhub'); return hub } },
    Project: { load: async () => ({ orgs: { isScratch: () => false }, config: { tasks }, runFlow }) }
  }
}

test('install_prod receives pinned dependencies and checks every write against the approved org', async () => {
  let ran = false
  await installRelease(env, runtime(async (flow, options, run) => {
    assert.equal(flow, 'install_prod')
    assert.deepEqual(options.install_managed, { version: env.VERSION })
    assert.deepEqual(options.update_dependencies, { packages_only: true, dependencies: [{ version_id: dependency }] })
    const target = { kind: 'sandbox', orgId: env.TARGET }
    const [guard] = run.guards
    assert.equal(guard.appliesTo({ writes: true }), true)
    assert.equal(await run.confirm(target), true)
    run.progress.connected('target', target)
    await guard.before({ org: target })
    for (const org of [{ ...target, kind: 'production' }, { ...target, orgId: env.HUB }]) {
      assert.equal(await run.confirm(org), false)
      assert.throws(() => run.progress.connected('target', org))
      await assert.rejects(guard.before({ org }))
    }
    ran = true
    return { success: true }
  }))
  assert.ok(ran)
})

test('a failed verification stops before the install and a configuration failure fails the job', async () => {
  const unexpected = async () => { throw new Error('Unexpected install') }
  await assert.rejects(installRelease(env, runtime(unexpected, false)), /promoted version/)
  await assert.rejects(installRelease({ ...env, TARGET: env.HUB }, runtime(unexpected)), /Invalid installation target/)
  await assert.rejects(installRelease({ ...env, NUMBER: '2.0.0.1' }, runtime(unexpected)), assert.AssertionError)
  await assert.rejects(installRelease(env, runtime(async () => ({ success: false }))), /configuration failed/)
})
