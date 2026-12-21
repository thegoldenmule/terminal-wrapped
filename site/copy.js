// The copy buttons. Without JavaScript they stay hidden and the commands can still be selected.
document.querySelectorAll('button[data-copy]').forEach(function (button) {
  var code = document.getElementById(button.dataset.copy);
  var status = button.parentElement.querySelector('[role=status]');

  // For browsers that keep the clipboard from pages opened as a file.
  function copyBySelecting() {
    var selection = getSelection();
    selection.selectAllChildren(code);
    if (!document.execCommand('copy')) throw new Error('copy refused');
    selection.removeAllRanges();
  }

  button.hidden = false;
  button.addEventListener('click', async function () {
    status.textContent = '';
    try {
      try {
        await navigator.clipboard.writeText(code.textContent);
      } catch {
        copyBySelecting();
      }
      status.textContent = 'Copied. No take-backs.';
    } catch {
      // The text is still selected.
      status.textContent = "Your browser won't. Copy it by hand.";
    }
  });
});
