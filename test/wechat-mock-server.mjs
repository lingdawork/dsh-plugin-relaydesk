import http from 'node:http'

/**
 * A small protocol-compatible fake of the WeChat Official Account API used in
 * tests. It actually listens on 127.0.0.1 and speaks HTTP + multipart, so the
 * production adapter's fetch/FormData/token/draft/verify path is exercised
 * end to end without touching the real WeChat platform or requiring secrets.
 */
export async function startWechatMock({
  appId = 'wx_test_appid',
  appSecret = 'test_secret',
  scenario: initialScenario = {},
} = {}) {
  const state = {
    scenario: Object.assign({}, initialScenario),
    tokens: new Map(),
    tokenSeq: 0,
    drafts: new Map(),
    draftSeq: 0,
    uploadSeq: 0,
    uploads: [],
    requests: [],
  }

  const json = (res, status, data) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(data))
  }

  const readBody = (req) =>
    new Promise((resolve) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => resolve(Buffer.concat(chunks)))
      req.on('error', () => resolve(Buffer.alloc(0)))
    })

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const path = url.pathname
    const scenario = state.scenario

    if (path === '/__control/state' && req.method === 'GET') {
      json(res, 200, {
        drafts: [...state.drafts.values()].map((d) => ({
          mediaId: d.media_id,
          title: d.news_item[0].title,
          author: d.news_item[0].author,
          digest: d.news_item[0].digest,
          thumbMediaId: d.news_item[0].thumb_media_id,
          content: d.news_item[0].content,
        })),
        uploads: state.uploads,
        requests: state.requests,
        tokenCount: state.tokens.size,
      })
      return
    }
    if (path === '/__control/reset' && req.method === 'POST') {
      state.scenario = {}
      state.tokens.clear()
      state.drafts.clear()
      state.uploads = []
      state.requests = []
      state.uploadSeq = 0
      state.draftSeq = 0
      json(res, 200, { ok: true })
      return
    }
    if (path === '/__control/scenario' && req.method === 'POST') {
      const body = await readBody(req)
      state.scenario = body.length ? JSON.parse(body.toString('utf8')) : {}
      json(res, 200, { ok: true, scenario: state.scenario })
      return
    }

    state.requests.push({ method: req.method, path, query: Object.fromEntries(url.searchParams) })

    if (path === '/cgi-bin/stable_token' && req.method === 'POST') {
      const raw = await readBody(req)
      let body = {}
      try {
        body = JSON.parse(raw.toString('utf8'))
      } catch {
        body = {}
      }
      if (scenario.tokenError) {
        json(res, 200, scenario.tokenError)
        return
      }
      if (body.appid !== appId) {
        json(res, 200, { errcode: 40013, errmsg: 'invalid appid' })
        return
      }
      if (body.secret !== appSecret) {
        json(res, 200, { errcode: 40125, errmsg: 'invalid appsecret' })
        return
      }
      const token = `mock_token_${++state.tokenSeq}`
      state.tokens.set(token, { createdAt: Date.now(), expiresAt: Date.now() + 7200 * 1000 })
      json(res, 200, { access_token: token, expires_in: 7200 })
      return
    }

    const token = url.searchParams.get('access_token') || ''
    if (!state.tokens.has(token)) {
      json(res, 200, { errcode: 40001, errmsg: 'invalid credential, access_token is invalid' })
      return
    }

    if (path === '/cgi-bin/material/get_materialcount' && req.method === 'GET') {
      if (scenario.materialPermissionError) {
        json(res, 200, scenario.materialPermissionError)
        return
      }
      json(res, 200, {
        voice_count: 0,
        video_count: 0,
        image_count: state.uploads.length,
        news_count: state.drafts.size,
      })
      return
    }

    if (path === '/cgi-bin/draft/count' && req.method === 'GET') {
      if (scenario.draftPermissionError) {
        json(res, 200, scenario.draftPermissionError)
        return
      }
      json(res, 200, { total_count: state.drafts.size })
      return
    }

    if (path === '/cgi-bin/material/add_material' && req.method === 'POST') {
      const raw = await readBody(req)
      if (scenario.coverError) {
        json(res, 200, scenario.coverError)
        return
      }
      const hasMultipart = raw.includes(Buffer.from('name="media"')) && raw.includes(Buffer.from('filename='))
      if (!hasMultipart) {
        json(res, 200, { errcode: 40005, errmsg: 'invalid file type' })
        return
      }
      const seq = ++state.uploadSeq
      const mediaId = `cover_media_${seq}`
      state.uploads.push({ kind: 'cover', mediaId, bytes: raw.length, filename: extractFilename(raw) })
      json(res, 200, { media_id: mediaId, url: `http://127.0.0.1:${server.address().port}/media/${mediaId}.png` })
      return
    }

    if (path === '/cgi-bin/media/uploadimg' && req.method === 'POST') {
      const raw = await readBody(req)
      if (scenario.bodyImageError) {
        json(res, 200, scenario.bodyImageError)
        return
      }
      const hasMultipart = raw.includes(Buffer.from('name="media"')) && raw.includes(Buffer.from('filename='))
      if (!hasMultipart) {
        json(res, 200, { errcode: 40005, errmsg: 'invalid file type' })
        return
      }
      const seq = ++state.uploadSeq
      const imageUrl = `http://127.0.0.1:${server.address().port}/img/${seq}.png`
      state.uploads.push({ kind: 'body', url: imageUrl, bytes: raw.length, filename: extractFilename(raw) })
      json(res, 200, { url: imageUrl })
      return
    }

    if (path === '/cgi-bin/draft/add' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      if (scenario.draftAddError) {
        json(res, 200, scenario.draftAddError)
        return
      }
      const item = Array.isArray(body.articles) ? body.articles[0] : null
      if (!item || !item.title) {
        json(res, 200, { errcode: 40007, errmsg: 'missing article' })
        return
      }
      const seq = ++state.draftSeq
      const mediaId = `draft_media_${seq}`
      const newsItem = {
        title: item.title,
        author: item.author || '',
        digest: item.digest || '',
        content: item.content || '',
        content_source_url: item.content_source_url || '',
        thumb_media_id: item.thumb_media_id || '',
        need_open_comment: item.need_open_comment || 0,
        only_fans_can_comment: item.only_fans_can_comment || 0,
        url: '',
      }
      state.drafts.set(mediaId, {
        media_id: mediaId,
        news_item: [newsItem],
        create_time: Math.floor(Date.now() / 1000),
        update_time: Math.floor(Date.now() / 1000),
      })
      json(res, 200, { media_id: mediaId })
      return
    }

    if (path === '/cgi-bin/draft/get' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      if (scenario.draftGetError) {
        json(res, 200, scenario.draftGetError)
        return
      }
      const draft = state.drafts.get(body.media_id)
      if (!draft) {
        json(res, 200, { errcode: 40007, errmsg: 'invalid media_id' })
        return
      }
      const copy = JSON.parse(JSON.stringify(draft))
      if (scenario.tamperGetTitle) copy.news_item[0].title = `${copy.news_item[0].title}（回查篡改）`
      json(res, 200, copy)
      return
    }

    json(res, 404, { errcode: 404, errmsg: `mock: unknown path ${path}` })
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const baseUrl = `http://127.0.0.1:${port}`

  return {
    url: baseUrl,
    port,
    state,
    setScenario(next) {
      state.scenario = Object.assign({}, next)
    },
    async close() {
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

function extractFilename(buffer) {
  const text = buffer.toString('latin1')
  const match = text.match(/filename="([^"]+)"/)
  return match ? match[1] : ''
}