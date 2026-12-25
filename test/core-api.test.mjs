import test from 'node:test'
import assert from 'node:assert/strict'

test('core façade exports community build and draft primitives for the official Pro plugin', async () => {
  const core = await import('dsh-plugin-relaydesk/core')
  for (const name of [
    'loadConfig',
    'saveConfig',
    'listArticles',
    'parseArticle',
    'buildArticle',
    'exportPackage',
    'createWechatDraft',
    'WechatDraftError',
    'platformStates',
  ]) {
    assert.equal(typeof core[name], 'function', `${name} should be exported as a function`)
  }
})