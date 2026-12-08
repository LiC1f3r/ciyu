(() => {
  'use strict';

  const sdkUrl = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const title = document.getElementById('email-action-title');
  const status = document.getElementById('email-action-status');
  const linkForm = document.getElementById('email-link-form');
  const linkField = document.getElementById('email-link');
  const linkSubmit = linkForm.querySelector('button');
  const form = document.getElementById('email-action-form');
  const passwordField = document.getElementById('email-action-password-field');
  const password = document.getElementById('email-action-password');
  const submit = document.getElementById('email-action-submit');
  const config = window.wordLabFirebaseConfig;
  let connection;
  const operations = {
    VERIFY_EMAIL: {
      title:'验证邮箱', prompt:'确认后即可在词屿开启云同步。', button:'确认验证',
      complete:'邮箱已验证。返回词屿，打开「我的账号」并点击「查看验证状态」。'
    },
    PASSWORD_RESET: {
      title:'重置密码', prompt:'为你的词屿账号设置一个新密码。', button:'保存新密码',
      complete:'密码已更新。返回词屿后可以用新密码登录。'
    },
    RECOVER_EMAIL: {
      title:'恢复邮箱', prompt:'确认将词屿账号恢复到原来的邮箱。', button:'恢复邮箱',
      complete:'账号邮箱已恢复。'
    },
    VERIFY_AND_CHANGE_EMAIL: {
      title:'更换邮箱', prompt:'确认使用新邮箱登录词屿。', button:'确认更换',
      complete:'邮箱已更换。返回词屿后可以用新邮箱登录。'
    }
  };

  function showError(error, duringSubmit = false) {
    const expired = ['auth/expired-action-code', 'auth/invalid-action-code', 'auth/user-not-found'].includes(error?.code);
    if (expired) {
      form.hidden = true;
      linkForm.hidden = false;
      status.textContent = '链接已过期、已使用或无效。请返回词屿，重发验证邮件或重新申请重置密码。';
    } else if (error?.code === 'auth/weak-password' || error?.code === 'auth/password-does-not-meet-requirements') {
      status.textContent = '请设置符合要求的新密码，至少 6 位。';
    } else {
      status.textContent = duringSubmit
        ? '暂时无法完成操作，请稍后再试。'
        : '暂时无法检查邮件链接，请稍后刷新此页重试。';
    }
  }

  async function connect() {
    const [core, identity] = await Promise.all(['app', 'auth'].map(name => import(`${sdkUrl}firebase-${name}.js`)));
    const {emulator, ...appConfig} = config;
    const auth = identity.initializeAuth(core.initializeApp(appConfig), {persistence:identity.inMemoryPersistence});
    if (emulator && ['localhost', '127.0.0.1'].includes(location.hostname)) {
      identity.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings:true});
    }
    return {identity, auth};
  }

  async function prepare(code) {
    status.textContent = '正在检查邮件链接…';
    connection ??= connect().catch(error => { connection = null; throw error; });
    const {identity, auth} = await connection;
    const {operation} = await identity.checkActionCode(auth, code);
    if (!Object.hasOwn(operations, operation)) {
      status.textContent = '词屿暂不支持此邮件操作。请返回词屿重新申请。';
      return;
    }

    const details = operations[operation];
    const resetPassword = operation === 'PASSWORD_RESET';
    linkForm.reset();
    linkForm.hidden = true;
    title.textContent = details.title;
    status.textContent = details.prompt;
    submit.textContent = details.button;
    passwordField.hidden = !resetPassword;
    password.disabled = !resetPassword;
    form.hidden = false;

    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      status.textContent = '正在处理…';
      try {
        if (resetPassword) {
          await identity.confirmPasswordReset(auth, code, password.value);
        } else {
          await identity.applyActionCode(auth, code);
        }
        form.reset();
        form.hidden = true;
        status.textContent = details.complete;
        history.replaceState(null, '', location.pathname);
      } catch (error) {
        showError(error, true);
      } finally {
        submit.disabled = false;
      }
    };
  }

  linkForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (linkSubmit.disabled) return;
    let link;
    try { link = new URL(linkField.value.trim()); }
    catch {
      status.textContent = '请粘贴以 https:// 开头的完整邮件链接。';
      return;
    }
    const isFirebaseAction = link.protocol === 'https:' && link.pathname === '/__/auth/action' &&
      [config?.authDomain, `${config?.projectId}.web.app`].includes(link.host);
    const isCiyuAction = link.origin === location.origin && link.pathname === location.pathname;
    const code = (isFirebaseAction || isCiyuAction) && link.searchParams.get('oobCode');
    if (!code) {
      status.textContent = '请复制词屿验证邮件或重置密码邮件里的完整链接。';
      return;
    }
    linkSubmit.disabled = true;
    try {
      await prepare(code);
    } catch (error) {
      showError(error);
    } finally {
      linkSubmit.disabled = false;
    }
  });

  const code = new URLSearchParams(location.search).get('oobCode');
  if (code) {
    prepare(code).catch(error => {
      linkForm.hidden = false;
      showError(error);
    });
  } else {
    status.textContent = '邮件里的链接打不开时，复制完整链接并粘贴到这里。';
    linkForm.hidden = false;
  }
})();
