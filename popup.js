document.addEventListener('DOMContentLoaded', async () => {
  const extractBtn = document.getElementById('extractBtn');
  const copyBtn = document.getElementById('copyBtn');
  const previewToggle = document.getElementById('previewToggle');
  const statusEl = document.getElementById('status');
  const previewEl = document.getElementById('preview');
  const notPrEl = document.getElementById('notPr');
  const contentEl = document.getElementById('content');

  let lastMarkdown = '';

  // Check if we're on a PR page
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !tab.url.match(/github\.com\/[^/]+\/[^/]+\/pull\/\d+/)) {
    contentEl.style.display = 'none';
    notPrEl.style.display = 'block';
    return;
  }

  function showStatus(msg, type = '') {
    statusEl.textContent = msg;
    statusEl.className = 'status ' + type;
    statusEl.style.display = 'block';
  }

  extractBtn.addEventListener('click', async () => {
    extractBtn.disabled = true;
    extractBtn.textContent = 'Extracting...';
    showStatus('Scanning PR for review comments...');

    try {
      const options = {
        groupByFile: document.getElementById('groupByFile').checked,
      };

      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'extract',
        options,
      });

      if (response.success) {
        lastMarkdown = response.markdown;
        previewEl.textContent = lastMarkdown;

        if (response.commentCount === 0) {
          showStatus('No review comments found. The PR may have no inline comments, or the GitHub API returned empty results.', 'error');
        } else {
          showStatus(`Found ${response.commentCount} review comment(s).`, 'success');
          copyBtn.style.display = 'block';
          previewToggle.style.display = 'block';
        }
      } else {
        showStatus(`Error: ${response.error}`, 'error');
      }
    } catch (err) {
      showStatus(
        'Could not connect to page. Try refreshing the GitHub tab and trying again.',
        'error'
      );
    }

    extractBtn.disabled = false;
    extractBtn.textContent = 'Extract Review Comments';
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lastMarkdown);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy to Clipboard';
      }, 1500);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = lastMarkdown;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy to Clipboard';
      }, 1500);
    }
  });

  previewToggle.addEventListener('click', () => {
    previewEl.style.display = previewEl.style.display === 'none' ? 'block' : 'none';
  });

});
