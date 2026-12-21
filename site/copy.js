// The copy button. Without JavaScript it stays hidden and the command can still be selected.
(function () {
  var code = document.getElementById('cmd');
  var button = document.querySelector('.command button');
  var status = document.querySelector('.command [role=status]');
  var timer;

  // For browsers that keep the clipboard from pages opened as a file.
  function copyBySelecting() {
    var selection = getSelection();
    selection.selectAllChildren(code);
    if (!document.execCommand('copy')) throw new Error('copy refused');
    selection.removeAllRanges();
  }

  button.hidden = false;
  button.addEventListener('click', async function () {
    clearTimeout(timer);
    status.textContent = '';
    try {
      try {
        await navigator.clipboard.writeText(code.textContent);
      } catch {
        copyBySelecting();
      }
      status.textContent = 'Copied';
    } catch {
      status.textContent = "Couldn't copy";
    }
    timer = setTimeout(function () { status.textContent = ''; }, 2000);
  });
})();
