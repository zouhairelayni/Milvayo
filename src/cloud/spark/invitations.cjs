// /src/cloud/spark/invitations.cjs
'use strict';

const { id, incarnation, memberRole } = require('./model.cjs');
const LIFE_MS = 24 * 60 * 60 * 1000;

function invitationId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw Error('Invalid invitation ID');
  return value;
}

function prepareInvitation(projectId, email, role, { now = Date.now(), crypto = globalThis.crypto, projectEpoch } = {}) {
  if (projectEpoch !== undefined && (!Number.isSafeInteger(projectEpoch) || projectEpoch < 0)) throw Error('Invalid project epoch');
  const recipient = String(email).trim().toLowerCase();
  if (recipient.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(recipient)) throw Error('Invalid invitation email');
  if (!Number.isSafeInteger(now) || now < 0) throw Error('Invalid invitation time');
  const random = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(random, byte => byte.toString(16).padStart(2, '0')).join('');
  return Object.freeze({ projectId: id(projectId), invitationId: invitationId(token), email: recipient,
    role: memberRole(role), expiryMs: now + LIFE_MS, ...(projectEpoch ? { projectEpoch } : {}) });
}

function invitationLink(appUrl, projectId, token) {
  const url = new URL(appUrl);
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw Error('Use the Milvayo HTTPS app URL');
  const fragment = new URLSearchParams({ invite: invitationId(token), project: id(projectId) });
  return url.toString().split('#', 1)[0] + '#' + fragment.toString();
}

function invitationFromLink(link, appUrl) {
  const url = new URL(link);
  const app = new URL(appUrl);
  if (app.protocol !== 'https:' || url.protocol !== app.protocol || !app.hostname || url.host !== app.host || url.pathname !== app.pathname ||
      url.username || url.password) throw Error('Invitation does not match the Milvayo app URL');
  const params = new URLSearchParams(url.hash.slice(1));
  return { projectId: id(params.get('project')), invitationId: invitationId(params.get('invite')) };
}

function createInvitations({ db, sdk, uid, root, pageConstraints }) {
  const invite = (projectId, token) =>
    sdk.doc(db, 'sparkProjects', id(projectId), 'invitations', invitationId(token));

  function sendInvitation({ projectId, invitationId: token, email, role, expiryMs, projectEpoch }) {
    return sdk.runTransaction(db, async tx => {
      const ref = invite(projectId, token);
      const existing = await tx.get(ref);
      if (existing.exists()) {
        const old = existing.data();
        if (old.email === email && old.role === role && old.expiresAt.toMillis() === expiryMs) {
          return { outcome: 'duplicate' };
        }
        throw Error('Invitation ID already used');
      }
      const project = (await tx.get(root(projectId))).data();
      if (project?.ownerUid !== uid) throw Error('Owner permission required');
      const lifecycle = incarnation(project.lifecycle);
      if (lifecycle.state !== 'active' || lifecycle.epoch !== (projectEpoch ?? 0)) {
        throw Object.assign(Error('Project incarnation changed'), { code: 'conflict' });
      }
      const typed=project.protocol===2&&project.state==='published'&&project.editVersion===1;
      if(!typed&&project.protocol!==1)throw Error('Invitations require an editable shared project');
      tx.set(ref, { email, role, expiresAt: sdk.Timestamp.fromMillis(expiryMs),
        ...(typed?{protocol:2}:{}),epoch:(project.inviteEpoch??0)+(typed?lifecycle.epoch:0),state:'pending',acceptedBy:'' });
      return { outcome: 'write' };
    });
  }

  async function acceptInvitation(projectId, token) {
    const ref = invite(projectId, token);
    try {
      return await sdk.runTransaction(db, async tx => {
        const snapshot = await tx.get(ref);
        const invitation = snapshot.data();
        if (invitation?.state === 'accepted' && invitation.acceptedBy === uid) return { outcome: 'duplicate' };
        if (invitation?.state !== 'pending') throw Error('Invitation unavailable');
        tx.update(root(projectId), {
          ['roles.' + uid]: memberRole(invitation.role),
          memberUids: sdk.arrayUnion(uid),
          [invitation.protocol===2?'aclRevision':'revision']: sdk.increment(1),
        });
        tx.set(sdk.doc(db, 'sparkProjects', id(projectId), 'inviteClaims', uid),
          { inviteId: token, claimedAt: sdk.serverTimestamp() });
        tx.update(ref, { state: 'accepted', acceptedBy: uid });
        return { outcome: 'write' };
      });
    } catch (error) {
      if (error.code !== 'permission-denied' && error.code !== 'aborted') throw error;
      // A concurrent winner can reach the rules before the SDK classifies a transaction retry.
      // Only server evidence for this exact invitation and account can acknowledge the loss.
      const current = await sdk.getDocFromServer(ref).catch(() => null);
      if (current?.data()?.state === 'accepted' && current.data().acceptedBy === uid) {
        return { outcome: 'duplicate' };
      }
      throw error;
    }
  }

  function revokeInvitation(projectId, token) {
    return sdk.runTransaction(db, async tx => {
      const ref = invite(projectId, token);
      const invitation = (await tx.get(ref)).data();
      if (invitation?.state === 'revoked') return { outcome: 'duplicate' };
      if (invitation?.state !== 'pending') throw Error('Invitation unavailable');
      tx.update(ref, { state: 'revoked' });
      return { outcome: 'write' };
    });
  }

  async function listInvitations(projectId, { pageLimit = 20, after = null } = {}) {
    const collection = sdk.collection(db, 'sparkProjects', id(projectId), 'invitations');
    const query = sdk.query(collection, ...pageConstraints(pageLimit, after));
    const snapshot = await sdk.getDocsFromServer(query);
    const rows = snapshot.docs.map(doc => {
      const invitation = doc.data();
      return { id: doc.id, email: invitation.email, role: invitation.role, state: invitation.state,
        expiryMs: invitation.expiresAt.toMillis() };
    });
    return { rows, nextCursor: rows.length === pageLimit ? rows.at(-1).id : null };
  }

  return { sendInvitation, acceptInvitation, revokeInvitation, listInvitations };
}

module.exports = { prepareInvitation, invitationLink, invitationFromLink, createInvitations };
