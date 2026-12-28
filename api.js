export function createApiModule({ getSTContext, resolveTHFn, notify, stApiConfig }) {
  function cleanApiUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    try {
      const parsed = new URL(trimmed);
      let path = parsed.pathname.replace(/\/+$/, '');
      path = path.replace(/\/(chat\/completions|models)$/i, '');
      parsed.pathname = (!path || path === '') ? '/v1' : path;
      return parsed.toString().replace(/\/+$/, '');
    } catch (_) {
      return trimmed.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
    }
  }

  function toggleV1Url(apiUrl) {
    if (!apiUrl) return '';
    try {
      const parsed = new URL(apiUrl);
      const path = parsed.pathname.replace(/\/+$/, '');
      parsed.pathname = path.toLowerCase().endsWith('/v1')
        ? path.slice(0, -3)
        : `${path}/v1`;
      return parsed.toString().replace(/\/+$/, '');
    } catch (_) {
      return apiUrl.endsWith('/v1') ? apiUrl.slice(0, -3) : `${apiUrl}/v1`;
    }
  }

  function cleanThinkingTags(rawText) {
    let text = String(rawText ?? '').trim();
    if (!text) return '';
    try {
      const stContext = getSTContext();
      if (typeof stContext?.parseReasoningFromString === 'function') {
        const parsed = stContext.parseReasoningFromString(text, { strict: false });
        if (parsed && typeof parsed.content === 'string' && parsed.content.trim()) {
          text = parsed.content.trim();
        }
      }
    } catch (_) {}
    text = text.replace(/<(?:think|thinking|thought)\b[^>]*>[\s\S]*?<\/(?:think|thinking|thought)>/gi, '');
    if (/<\/(?:think|thinking|thought)>/i.test(text)) {
      text = text.split(/<\/(?:think|thinking|thought)>/i).pop();
    }
    text = text.replace(/<(?:think|thinking|thought)\b[^>]*>[\s\S]*$/i, '');
    return text.trim();
  }

  function buildCustomApiConfig(apiSettings, targetUrl) {
    const temp = Number(apiSettings.temperature);
    const maxTok = Number(apiSettings.maxTokens);
    const effort = apiSettings.reasoningEffort?.trim() || '';
    const customApi = {
      apiurl: targetUrl,
      key: apiSettings.key || '',
      model: apiSettings.model,
      temperature: Number.isFinite(temp) ? temp : 0.7,
      max_tokens: Number.isFinite(maxTok) && maxTok > 0 ? maxTok : 4000,
    };
    if (effort || (Array.isArray(apiSettings.excludeParams) && apiSettings.excludeParams.length > 0)) {
      customApi.source = 'custom';
      if (effort) customApi.custom_include_body = { reasoning_effort: effort };
      if (Array.isArray(apiSettings.excludeParams) && apiSettings.excludeParams.length > 0) {
        customApi.custom_exclude_body = apiSettings.excludeParams.map(p => p.trim()).filter(Boolean);
      }
    } else {
      customApi.source = 'openai';
    }
    return customApi;
  }

  function normalizeModelList(rawResult) {
    const arr = Array.isArray(rawResult)
      ? rawResult
      : (Array.isArray(rawResult?.data) ? rawResult.data : []);
    const unique = new Set();
    arr.forEach(item => {
      const name = typeof item === 'string'
        ? item.trim()
        : String(item?.id ?? item?.model ?? item?.name ?? '').trim();
      if (name) unique.add(name);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }

  async function fetchModelListViaProxy(url, key, onUrlFixedCallback = null) {
    const cleanUrl = cleanApiUrl(url);
    if (!cleanUrl) throw new Error('请先填写有效的 API 地址');

    const callGetModels = async (u) => {
      const fn = resolveTHFn('getModelList');
      if (fn) {
        const res = await fn({ apiurl: u, key: key || '' });
        const normalized = normalizeModelList(res);
        if (normalized.length > 0) return normalized;
        throw new Error('接口返回的模型列表为空');
      }

      const headers = { 'Content-Type': 'application/json' };
      if (key) headers['Authorization'] = `Bearer ${key}`;
      const resp = await fetch(`${u}/models`, { method: 'GET', headers });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const normalized = normalizeModelList(json);
      if (normalized.length > 0) return normalized;
      throw new Error('接口返回的模型列表为空');
    };

    try {
      return await callGetModels(cleanUrl);
    } catch (err) {
      const altUrl = toggleV1Url(cleanUrl);
      if (altUrl && altUrl !== cleanUrl) {
        try {
          const models = await callGetModels(altUrl);
          stApiConfig.url = altUrl;
          if (typeof onUrlFixedCallback === 'function') onUrlFixedCallback(altUrl);
          return models;
        } catch (_) {}
      }
      throw err;
    }
  }

  async function callAIMessages(messages, genIdPrefix = 'xiandao', signal = null, apiSettings = stApiConfig, appName = '末日') {
    const genId = (genIdPrefix && (genIdPrefix.includes('_gen_') || genIdPrefix.includes('_step_')))
      ? genIdPrefix
      : `${genIdPrefix || 'script'}_gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const rawList = Array.isArray(messages)
      ? messages
      : [{ role: 'user', content: String(messages ?? '') }];

    const orderedPrompts = rawList
      .map(m => ({
        role: (m?.role === 'system' || m?.role === 'assistant' || m?.role === 'user') ? m.role : 'user',
        content: String(m?.content ?? '').trim()
      }))
      .filter(m => m.content.length > 0);

    if (orderedPrompts.length === 0) {
      notify('warning', '没有有效的提示词条目，请检查预设配置', appName);
      return null;
    }

    const timeoutMs = Math.max(10000, Number(apiSettings.timeout) || 180000);
    const isStream = Boolean(apiSettings.stream);
    let isTimeout = false;
    let isManualAbort = false;
    let timer = null;

    const stopCurrentGen = () => {
      try {
        const stopFn = resolveTHFn('stopGenerationById');
        if (stopFn) stopFn(genId);
      } catch (_) {}
    };

    return new Promise(async (resolve) => {
      const onAbort = () => {
        if (isManualAbort || isTimeout) return;
        isManualAbort = true;
        if (timer) clearTimeout(timer);
        stopCurrentGen();
        resolve(null);
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });

      timer = setTimeout(() => {
        if (isManualAbort) return;
        isTimeout = true;
        stopCurrentGen();
        notify('error', `API 请求超时 (>${Math.floor(timeoutMs / 1000)}秒)`, appName);
        resolve(null);
      }, timeoutMs);

      try {
        const genRawFn = resolveTHFn('generateRaw');
        if (!genRawFn) {
          throw new Error('未检测到酒馆助手 generateRaw 函数，请确认已启用 JS-Slash-Runner 扩展');
        }

        const executeGenRaw = async (promptsToUse) => {
          const baseConfig = {
            generation_id: genId,
            should_stream: isStream,
            should_silence: true,
            should_return_reasoning: false,
            ordered_prompts: promptsToUse
          };

          if (apiSettings.useTavernApi) {
            return await genRawFn(baseConfig);
          } else {
            const cleanUrl = cleanApiUrl(apiSettings.url);
            if (!cleanUrl) throw new Error('请先在设置中填写独立 API Address');
            if (!apiSettings.model) throw new Error('请先在设置中填写 Model 模型名称');
            try {
              return await genRawFn({
                ...baseConfig,
                custom_api: buildCustomApiConfig(apiSettings, cleanUrl)
              });
            } catch (firstErr) {
              if (isManualAbort || isTimeout) throw firstErr;
              const altUrl = toggleV1Url(cleanUrl);
              if (altUrl && altUrl !== cleanUrl) {
                const retryRes = await genRawFn({
                  ...baseConfig,
                  custom_api: buildCustomApiConfig(apiSettings, altUrl)
                });
                apiSettings.url = altUrl;
                return retryRes;
              }
              throw firstErr;
            }
          }
        };

        let rawResult;
        try {
          rawResult = await executeGenRaw(orderedPrompts);
        } catch (err1) {
          if (isManualAbort || isTimeout) return;
          const mergedPrompts = [];
          for (const p of orderedPrompts) {
            if (mergedPrompts.length > 0 && mergedPrompts[mergedPrompts.length - 1].role === p.role) {
              mergedPrompts[mergedPrompts.length - 1].content += '\n\n' + p.content;
            } else {
              mergedPrompts.push({ role: p.role, content: p.content });
            }
          }
          if (mergedPrompts.length > 1 && mergedPrompts[mergedPrompts.length - 1].role === 'assistant') {
            const lastAst = mergedPrompts.pop();
            mergedPrompts[mergedPrompts.length - 1].content += `\n\n【请直接以此开头继续输出】：\n${lastAst.content}`;
          }
          rawResult = await executeGenRaw(mergedPrompts);
        }

        if (isManualAbort || isTimeout) return;
        const textResult = typeof rawResult === 'string'
          ? rawResult
          : (rawResult?.content ?? JSON.stringify(rawResult ?? ''));
        const cleaned = cleanThinkingTags(textResult);
        if (!cleaned) throw new Error('AI 返回了空内容');
        resolve(cleaned);
      } catch (err) {
        if (isManualAbort || isTimeout) return;
        if (err?.name === 'AbortError' || String(err?.message).includes('abort')) {
          resolve(null);
          return;
        }
        console.error(`[${appName} ${genIdPrefix}] API异常:`, err);
        const rawErrMsg = String(err?.message || err);
        if (rawErrMsg.includes('<!doctype') || rawErrMsg.includes('<html') || rawErrMsg.includes("Unexpected token '<'")) {
          notify('error', 'API 站点返回了网页而非 JSON（请检查主 API 连接，或开启「流式传输」/切换独立 API）', appName);
        } else {
          notify('error', `状态栏请求失败: ${rawErrMsg}`, appName);
        }
        resolve(null);
      } finally {
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
    });
  }

  return {
    fetchModelListViaProxy,
    callAIMessages
  };
}
