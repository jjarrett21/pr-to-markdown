(() => {
  function parsePRUrl() {
    const match = window.location.pathname.match(/\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
    if (!match) return null;
    return { owner: match[1], repo: match[2], number: match[3] };
  }

  // ── Extraction: JSON props embedded in discussion_r* elements ──

  function extractFromEmbeddedJSON() {
    const comments = [];
    document.querySelectorAll('[id^="discussion_r"]').forEach((el) => {
      try {
        const raw = el.textContent.trim();
        if (!raw.startsWith('{')) return;
        const data = JSON.parse(raw);
        comments.push(...walkJSON(data.props || data));
      } catch {}
    });
    return comments;
  }

  function walkJSON(obj, depth = 0) {
    if (depth > 10 || !obj || typeof obj !== 'object') return [];
    const results = [];

    if (typeof obj.body === 'string' && obj.body.trim() && !isOverviewComment(obj.body)) {
      const path = obj.path || obj.filePath || obj.subject || '';
      const line = obj.line || obj.endLine || obj.originalLine || obj.position || '';
      const startLine = obj.startLine || obj.originalStartLine || obj.start_line || '';
      const diffHunk = obj.diffHunk || obj.diff_hunk || '';

      results.push({
        body: obj.body.trim(),
        path: String(path),
        lineRange: startLine && startLine !== line ? `${startLine}-${line}` : String(line || ''),
        diffHunk: typeof diffHunk === 'string' ? trimDiffHunk(diffHunk) : '',
      });
    }

    const children = Array.isArray(obj) ? obj : Object.values(obj);
    children.forEach((val) => {
      if (val && typeof val === 'object') results.push(...walkJSON(val, depth + 1));
    });

    return results;
  }

  // ── Extraction fallback: DOM-based ──

  function extractFromThreads() {
    const comments = [];
    document.querySelectorAll('.review-thread-component').forEach((thread) => {
      const summaryEl = thread.querySelector('summary');
      const headerText = summaryEl ? summaryEl.textContent.trim() : thread.textContent.trim();

      const pathMatch = headerText.match(/^([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+)/m);
      const path = pathMatch ? pathMatch[1] : '';

      const lineMatch = headerText.match(/Comment on lines?\s+(?:\+?)(\d+)\s*(?:to\s+(?:\+?)(\d+))?/i);
      const lineRange = lineMatch
        ? lineMatch[2] ? `${lineMatch[1]}-${lineMatch[2]}` : lineMatch[1]
        : '';

      thread.querySelectorAll('.markdown-body').forEach((bodyEl) => {
        if (bodyEl.closest('.js-preview-body')) return;
        if (summaryEl && summaryEl.contains(bodyEl)) return;

        const body = bodyEl.innerText.trim();
        if (!body || isOverviewComment(body)) return;

        comments.push({ body, path, lineRange, diffHunk: '' });
      });
    });
    return comments;
  }

  // ── Helpers ──

  function isOverviewComment(body) {
    if (!body) return true;
    const patterns = [
      /pull request overview/i,
      /reviewed \d+ out of \d+ changed files/i,
      /copilot reviewed/i,
      /files not reviewed/i,
      /generated \d+ comments/i,
      /show a summary per file/i,
    ];
    return patterns.filter((p) => p.test(body)).length >= 2;
  }

  function trimDiffHunk(hunk) {
    if (!hunk) return '';
    return hunk.split('\n').slice(-12).join('\n');
  }

  function extractComments() {
    const seen = new Set();
    const dedup = (list) =>
      list.filter((c) => {
        const key = `${c.path}:${c.body.slice(0, 100)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    let comments = extractFromEmbeddedJSON();
    if (comments.length > 0) return dedup(comments);

    comments = extractFromThreads();
    return dedup(comments);
  }

  // ── Formatting ──

  function formatAsMarkdown(metadata, comments, options = {}) {
    const { groupByFile = true } = options;
    const lines = [];

    lines.push(
      'You are resolving code review feedback on a pull request. Your job is to read each reviewer comment below and make the exact changes requested to the codebase.'
    );
    lines.push('');
    lines.push('## Context');
    lines.push('');
    if (metadata.repo) lines.push(`- **Repository:** ${metadata.owner}/${metadata.repo}`);
    if (metadata.number) lines.push(`- **PR:** #${metadata.number}`);
    if (metadata.title) lines.push(`- **Title:** ${metadata.title}`);
    lines.push(`- **URL:** ${metadata.url}`);
    lines.push('');
    lines.push('## Task');
    lines.push('');
    lines.push('For each review comment below:');
    lines.push('');
    lines.push('1. Open the file referenced in the comment');
    lines.push('2. Find the code at the specified location');
    lines.push('3. Apply the change the reviewer is requesting');
    lines.push('4. If the reviewer left a code suggestion, use it exactly');
    lines.push('5. If the feedback is ambiguous, make your best judgment and note what you assumed');
    lines.push('');
    lines.push(
      'Do NOT skip any comments. Address every single one. After making all changes, give a brief summary of what you changed and why.'
    );
    lines.push('');
    lines.push('---');
    lines.push('');

    if (groupByFile) {
      const byFile = {};
      const noFile = [];
      comments.forEach((c) => {
        if (c.path) {
          if (!byFile[c.path]) byFile[c.path] = [];
          byFile[c.path].push(c);
        } else {
          noFile.push(c);
        }
      });

      let idx = 1;
      for (const [filePath, fileComments] of Object.entries(byFile)) {
        lines.push(`## \`${filePath}\``);
        lines.push('');
        fileComments.forEach((c) => lines.push(formatComment(c, idx++)));
      }
      if (noFile.length) {
        lines.push('## General');
        lines.push('');
        noFile.forEach((c) => lines.push(formatComment(c, idx++)));
      }
    } else {
      comments.forEach((c, i) => lines.push(formatComment(c, i + 1)));
    }

    return lines.join('\n');
  }

  function formatComment(c, idx) {
    const lines = [];
    if (c.path) {
      const loc = c.lineRange ? `${c.path}:${c.lineRange}` : c.path;
      lines.push(`### ${idx}. \`${loc}\``);
    } else {
      lines.push(`### ${idx}.`);
    }
    lines.push('');
    if (c.diffHunk) {
      lines.push('```');
      lines.push(c.diffHunk);
      lines.push('```');
      lines.push('');
    }
    lines.push(c.body);
    lines.push('');
    lines.push('---');
    lines.push('');
    return lines.join('\n');
  }

  // ── Message handler ──

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extract') {
      try {
        const pr = parsePRUrl();
        if (!pr) {
          sendResponse({ success: false, error: 'Not a GitHub PR page' });
          return;
        }
        const titleEl = document.querySelector(
          '.js-issue-title, .gh-header-title .markdown-title'
        );
        const metadata = {
          owner: pr.owner,
          repo: pr.repo,
          number: pr.number,
          title: titleEl ? titleEl.textContent.trim() : '',
          url: window.location.href,
        };
        const comments = extractComments();
        const markdown = formatAsMarkdown(metadata, comments, request.options || {});
        sendResponse({ success: true, markdown, commentCount: comments.length });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    }
    return true;
  });
})();
