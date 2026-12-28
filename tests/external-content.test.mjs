import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the component's initialization without a Salesforce runtime.
const source = readFileSync(new URL('../force-app/main/default/lwc/docsUnlocked/docsUnlocked.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '')
    .replace(/@(api|track) /g, '')
    .replace('export default class', 'class');

async function initialize(settings, window = {}) {
    const container = { setAttribute() {}, children: [{}] };
    const DocsUnlocked = runInNewContext(source + '\nDocsUnlocked', {
        window, URL, LightningElement: class {}, NavigationMixin: base => base,
        DOCS_UNLOCKED: '/s/sfsites/c/resource/123/docsUnlocked',
        loadScript: async () => {}, setTimeout: callback => callback()
    });
    const component = Object.assign(new DocsUnlocked(), settings);
    component.template = { querySelector: () => container };
    component.showError = message => { window.error = message; };
    component.loadFromGitProvider = async () => { window.git = true; };
    window.initDocsApp = () => { window.started = true; };
    await component.initializeComponent();
    return window;
}

test('external content replaces stale GitHub and Apex state', async () => {
    const state = await initialize({ contentBaseUrl: '  https://cdn.example.org/docs/v1/  ' }, {
        DOCS_PRELOADED_CONTENT: { files: {} },
        DOCS_VERSION_SELECTOR: { enabled: true },
        DOCS_GET_TREE_JSON() {},
        DOCS_GET_FILE_CONTENT() {}
    });
    assert.ok(state.started, state.error);
    assert.equal(state.DOCS_EXTERNAL_CONTENT, true);
    assert.equal(state.DOCS_CONTENT_RESOURCE_BASE_URL, 'https://cdn.example.org/docs/v1');
    assert.ok(!state.DOCS_PRELOADED_CONTENT);
    assert.ok(!state.DOCS_VERSION_SELECTOR?.enabled);
    assert.ok(!state.DOCS_GET_TREE_JSON);
    assert.ok(!state.DOCS_GET_FILE_CONTENT);
});

test('blank URL preserves Experience Cloud resource paths and Apex access', async () => {
    const state = await initialize({ contentBaseUrl: '  ', contentResourceName: 'manual' }, {
        DOCS_EXTERNAL_CONTENT: true
    });
    assert.ok(state.started, state.error);
    assert.equal(state.DOCS_EXTERNAL_CONTENT, false);
    assert.equal(state.DOCS_CONTENT_RESOURCE_BASE_URL, '/s/sfsites/c/resource/123/manual');
    assert.equal(typeof state.DOCS_GET_TREE_JSON, 'function');
    assert.equal(typeof state.DOCS_GET_FILE_CONTENT, 'function');
});

test('a named GitHub source still takes priority', async () => {
    const state = await initialize({ docSourceName: 'repo', contentBaseUrl: 'https://cdn.example.org' });
    assert.ok(state.git);
    assert.ok(!state.started);
});

test('invalid roots report an error without starting a fallback viewer', async () => {
    for (const contentBaseUrl of [
        'http://cdn.example.org', '/relative', 'https://user:pass@cdn.example.org',
        'https://cdn.example.org/?key=value', 'https://cdn.example.org/#section'
    ]) {
        const state = await initialize({ contentBaseUrl });
        assert.match(state.error, /Content Base URL/i);
        assert.ok(!state.started);
    }
});
