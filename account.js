(() => {
  'use strict';

  const sdkUrl = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const ownerKey = 'ciyu-cloud-owner-v1';
  const chunkSize = 500000;
  const maxChunks = 8;
  const maxDecodedSize = 100 * 1024 * 1024;
  let connection;

  function connect() {
    if (!connection) {
      connection = Promise.all(['app','auth','firestore-lite'].map(name => import(`${sdkUrl}firebase-${name}.js`)))
        .then(async ([core, identity, firestore]) => {
          const {emulator, ...config} = window.wordLabFirebaseConfig;
          const app = core.initializeApp(config);
          const auth = identity.getAuth(app);
          auth.languageCode = 'zh-CN';
          const db = firestore.getFirestore(app);
          if (emulator && ['localhost','127.0.0.1'].includes(location.hostname)) {
            identity.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings:true});
            firestore.connectFirestoreEmulator(db, '127.0.0.1', 8080);
          }
          await auth.authStateReady();
          return {identity, auth, firestore, db};
        }).catch(error => { connection = null; throw error; });
    }
    return connection;
  }

  async function user() {
    const {auth} = await connect();
    return auth.currentUser;
  }

  async function logIn(email, password) {
    const {identity, auth} = await connect();
    await identity.signInWithEmailAndPassword(auth, email, password);
  }

  async function register(email, password) {
    const {identity, auth} = await connect();
    const {user} = await identity.createUserWithEmailAndPassword(auth, email, password);
    await identity.sendEmailVerification(user);
  }

  async function resend() {
    const {identity, auth} = await connect();
    await identity.sendEmailVerification(auth.currentUser);
  }

  async function refresh() {
    const {identity, auth} = await connect();
    if (auth.currentUser) {
      await identity.reload(auth.currentUser);
      await identity.getIdToken(auth.currentUser, true);
    }
  }

  async function reset(email) {
    const {identity, auth} = await connect();
    try { await identity.sendPasswordResetEmail(auth, email); }
    catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
  }

  async function logOut() {
    const {identity, auth} = await connect();
    await identity.signOut(auth);
  }

  async function decode(parts) {
    const reader = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let json = '';
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxDecodedSize) throw new Error('云端备份过大，无法在此浏览器打开。');
        json += decoder.decode(value, {stream:true});
      }
      return window.wordLabBackup.parse(JSON.parse(json + decoder.decode()));
    } finally { await reader.cancel(); }
  }

  async function encode(snapshot) {
    const input = new Blob([JSON.stringify(snapshot)]);
    if (input.size > maxDecodedSize) throw new Error('词书和记录超过云端同步容量，可以在「备份与恢复」下载完整备份。');
    const stream = input.stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    if (bytes.length > chunkSize * maxChunks) throw new Error('词书和记录超过云端同步容量，可以在「备份与恢复」下载完整备份。');
    return bytes;
  }

  async function sync(local, expectedUid) {
    const {auth, firestore, db} = await connect();
    await refresh();
    const account = auth.currentUser;
    if (!account || account.uid !== expectedUid || !account.emailVerified) throw new Error('请先登录并验证邮箱。');
    if (!window.CompressionStream || !window.DecompressionStream) throw new Error('此浏览器暂不支持云端同步，可以通过备份文件迁移记录。');
    const bound = localStorage.getItem(ownerKey);
    if (bound && bound !== account.uid) throw new Error('此浏览器的学习记录已关联另一个账号。请使用原账号或另一个浏览器配置同步。');
    localStorage.setItem(ownerKey, account.uid);

    const {doc, Bytes, runTransaction, serverTimestamp} = firestore;
    const manifest = doc(db, 'users', account.uid, 'ciyuCloud', 'state');
    const slot = index => doc(db, 'users', account.uid, 'ciyuCloud', `part-${index}`);
    return runTransaction(db, async transaction => {
      if (auth.currentUser?.uid !== account.uid || localStorage.getItem(ownerKey) !== account.uid) throw new Error('账号已切换，请重新发起同步。');
      const previous = await transaction.get(manifest);
      let previousCount = 0;
      let merged = local;
      if (previous.exists()) {
        const {count, version} = previous.data();
        if (version !== 1 || !Number.isInteger(count) || count < 1 || count > maxChunks) throw new Error('当前无法读取云端备份，本机数据仍可继续使用。');
        previousCount = count;
        const parts = await Promise.all(Array.from({length:count}, (_, index) => transaction.get(slot(index))));
        const bytes = parts.map(part => {
          if (!part.exists() || !(part.data().data instanceof Bytes)) throw new Error('云端备份不完整，请稍后重试。');
          return part.data().data.toUint8Array();
        });
        merged = window.wordLabBackup.merge(local, await decode(bytes));
      }
      const data = await encode(window.wordLabBackup.create(merged.state, merged.books));
      const count = Math.ceil(data.length / chunkSize);
      for (let index = 0; index < count; index++) {
        transaction.set(slot(index), {data:Bytes.fromUint8Array(data.subarray(index * chunkSize, (index + 1) * chunkSize))});
      }
      for (let index = count; index < previousCount; index++) transaction.delete(slot(index));
      transaction.set(manifest, {version:1, count, savedAt:serverTimestamp()});
      return merged;
    });
  }

  function message(error, operation) {
    if (operation === 'sync' && ['unavailable', 'deadline-exceeded', 'unknown'].includes(error?.code)) {
      return '暂时连不上云端。本机的词书和进度仍可使用。你可以重试同步或下载本机备份。';
    }
    const replies = {
      'auth/invalid-credential':'邮箱或密码有误。', 'auth/wrong-password':'邮箱或密码有误。',
      'auth/user-not-found':'邮箱或密码有误。', 'auth/email-already-in-use':'这个邮箱已注册，请登录或重置密码。',
      'auth/invalid-email':'请检查邮箱格式。', 'auth/weak-password':'密码至少需要 6 位。',
      'auth/too-many-requests':'尝试次数较多，请稍后再试。', 'auth/network-request-failed':'暂时连不上邮箱服务，请稍后重试。',
      'permission-denied':'当前无法访问云端备份，请先确认邮箱已验证。', 'unavailable':'暂时连不上云端，请稍后重试。'
    };
    if (error.code) return replies[error.code] ?? '操作暂未完成，请稍后重试。';
    return /[\u3400-\u9fff]/u.test(error.message ?? '') ? error.message : '操作暂未完成，请稍后重试。';
  }

  window.wordLabAccount = {user, logIn, register, resend, refresh, reset, logOut, sync, message};
})();
