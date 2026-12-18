/* eslint-disable no-restricted-syntax */
import { getToken } from './lib/auth';

// https://allover.twodee.org/remote-state/fetching-memories/
async function assertResponse(response) {
  if (response.status >= 200 && response.status < 300) {
    return response;
  }
  // Include response body in error for debugging
  let detail = '';
  try {
    const body = await response.clone().text();
    detail = ` — ${body}`;
  } catch (_) { /* ignore */ }
  throw new Error(`${response.status}: ${response.statusText}${detail}`);
}

async function getDjangoToken() {
  return getToken();
}

async function makeRequest(
  endpoint,
  method = 'GET',
  body = null,
  headers = {},
) {
  const token = await getDjangoToken();
  if (!token) return {};

  const requestHeaders = {
    ...headers,
    Authorization: `Token ${token}`,
    'Content-Type': 'application/json',
  };

  const API = `${process.env.NEXT_PUBLIC_BACKEND_HOST}/api`;
  const url = `${API}/${endpoint}`;

  const response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : null,
  });

  await assertResponse(response);

  const data = await response.json();
  return data;
}

export async function getEnrollments() {
  const endpoint = 'enrollments/';
  const json = await makeRequest(endpoint);
  return json;
}

// Research surveys that are due for the current user (reminders only).
export async function getDueSurveys() {
  const endpoint = 'surveys/';
  const json = await makeRequest(endpoint);
  return Array.isArray(json) ? json : [];
}

// First-time teacher setup progress: { onboarded_at, surveys_due, course, student_count }
export async function getOnboarding() {
  const endpoint = 'users/onboarding/';
  const json = await makeRequest(endpoint);
  return json;
}

export async function mutateFinishOnboarding() {
  const endpoint = 'users/onboarding/';
  const json = await makeRequest(endpoint, 'POST');
  return json;
}

export function getStudentAssignments(slug) {
  return async () => {
    const endpoint = `courses/${slug}/assignments/`;
    const json = await makeRequest(endpoint);
    return json;
  };
}

export function getAllPieces(slug) {
  return async () => {
    const endpoint = `courses/${slug}/piece-plans/`;
    const json = await makeRequest(endpoint);
    return json.map((r) => ({ ...r.piece, piece_plan_id: r.id }));
  };
}

export function mutateAssignPiece(slug) {
  return async (piecePlanId) => {
    const endpoint = `courses/${slug}/assign_piece_plan/`;
    const json = await makeRequest(endpoint, 'POST', {
      piece_plan_id: piecePlanId,
    });
    return json;
  };
}

export function mutateUnassignPiece(slug) {
  return async (piece) => {
    const endpoint = `courses/${slug}/unassign/`;
    const json = await makeRequest(endpoint, 'POST', { piece_id: piece.id });
    return json;
  };
}

export function getRecentSubmissions({ slug, piece, partType }) {
  return async () => {
    const endpoint = `courses/${slug}/submissions/recent/?piece_slug=${piece}&activity_name=${partType}`;
    const json = await makeRequest(endpoint);
    return json;
  };
}

export function mutateGradeSubmission(slug) {
  return async ({ studentSubmission, rhythm, tone, expression, grader }) => {
    const endpoint = `courses/${slug}/grades/`;
    const body = {
      student_submission: [studentSubmission],
      own_submission: [],
      rhythm,
      tone,
      expression,
      grader,
    };

    const json = await makeRequest(endpoint, 'POST', body);

    return json;
  };
}

// should i make this mutator optionally have a recording or??
export function mutateCreateSubmission({ slug }) {
  return async (submission, assignmentId) => {
    const endpoint = `courses/${slug}/assignments/${assignmentId}/submissions/`;

    const json = await makeRequest(endpoint, 'POST', submission);

    return json;
  };
}

export async function getMySubmissionsForAssignment({ slug, assignmentId }) {
  const endpoint = `courses/${slug}/assignments/${assignmentId}/submissions/`;
  const json = await makeRequest(endpoint);
  return json;
}

export function mutateCourse(slug) {
  // expecting params to be any subset of name, start_date, end_date, slug
  return async (params) => {
    const endpoint = `courses/${slug}/`;

    const json = await makeRequest(endpoint, 'PATCH', params);

    return json;
  };
}

export async function mutateAssignmentInstrument(slug, pieceId, instrument) {
  const endpoint = `courses/${slug}/change_piece_instrument/`;
  const body = { piece_id: pieceId, instrument_id: instrument.id };

  const json = await makeRequest(endpoint, 'PATCH', body);

  return json;
}

export function getAssignedPieces(assignments) {
  return () => {
    const pieces = {};
    if (Object.values(assignments).length === 0) return pieces;

    for (const pieceKey of Object.keys(assignments)) {
      for (const pieceAssignment of assignments[pieceKey]) {
        if (!(pieceKey in pieces)) {
          pieces[pieceKey] = {
            id: pieceAssignment.piece_id,
            name: pieceAssignment.piece_name,
            activities: {},
            slug: pieceAssignment.piece_slug,
          };
        }
        const actType = pieceAssignment.activity_type_name;
        const actCat = pieceAssignment.activity_type_category;
        pieces[pieceKey].activities[`${actCat}-${actType}`] = {
          name: actType,
          category: actCat,
        };
      }
    }
    return pieces;
  };
}

// ========== Activity Progress API ==========

export async function getActivityProgress({ slug, assignmentId }) {
  const endpoint = `courses/${slug}/assignments/${assignmentId}/activity-progress/`;
  try {
    const json = await makeRequest(endpoint);
    return json;
  } catch (error) {
    // Return null if not found (first time accessing)
    if (error.message.includes('404')) {
      return null;
    }
    throw error;
  }
}

export function mutateLogActivityEvent({ slug, assignmentId }) {
  return async ({ operation, step, data = {} }) => {
    const endpoint = `courses/${slug}/assignments/${assignmentId}/activity-progress/log_event/`;
    const body = { operation, step, data };
    const json = await makeRequest(endpoint, 'POST', body);
    return json;
  };
}

export function mutateSubmitActivityStep({ slug, assignmentId }) {
  return async ({ questionResponses = {}, step = null }) => {
    const endpoint = `courses/${slug}/assignments/${assignmentId}/activity-progress/submit_step/`;
    const body = { question_responses: questionResponses };
    if (step !== null) {
      body.step = step;
    }
    const json = await makeRequest(endpoint, 'POST', body);
    return json;
  };
}

export function mutateSaveQuestionResponse({ slug, assignmentId }) {
  return async ({ questionId, response }) => {
    const endpoint = `courses/${slug}/assignments/${assignmentId}/activity-progress/save_response/`;
    const body = { question_id: questionId, response };
    const json = await makeRequest(endpoint, 'POST', body);
    return json;
  };
}

export function mutateSaveAudioState({ slug, assignmentId }) {
  return async ({ audioUrl, editHistory, metadata }) => {
    const endpoint = `courses/${slug}/assignments/${assignmentId}/activity-progress/save_audio_state/`;
    const body = {
      audio_url: audioUrl,
      edit_history: editHistory,
      metadata,
    };
    const json = await makeRequest(endpoint, 'POST', body);
    return json;
  };
}

export function getRoster(slug) {
  return async () => {
    const endpoint = `courses/${slug}/roster/`;
    const json = await makeRequest(endpoint);
    return json;
  };
}

export async function getInstrumentConfigurations() {
  const endpoint = "configs/";
  const json = await makeRequest(endpoint);
  return json;
}

// When audioFile is provided, sends as multipart/form-data so Django's FileField can process it.
// Otherwise sends as JSON like before.
export async function mutateInstrumentConfiguration(config_id, instrument_config_update, audioFile = null) {
  const endpoint = `configs/${config_id}/`;
  if (audioFile) {
    const formData = buildConfigFormData(instrument_config_update, audioFile);
    return makeFormDataRequest(endpoint, 'PATCH', formData);
  }
  const json = await makeRequest(endpoint, 'PATCH', instrument_config_update);
  return json;
}

export async function deleteInstrumentConfiguration(config_id) {
  const token = await getDjangoToken();
  if (!token) return;

  const API = `${process.env.NEXT_PUBLIC_BACKEND_HOST}/api`;
  const url = `${API}/configs/${config_id}/`;

  const response = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Token ${token}` },
  });

  if (response.status !== 204 && (response.status < 200 || response.status >= 300)) {
    throw new Error(`${response.status}: ${response.statusText}`);
  }
}

export async function createInstrumentConfiguration(instrument_config, audioFile = null) {
  const endpoint = `configs/`;
  if (audioFile) {
    const formData = buildConfigFormData(instrument_config, audioFile);
    return makeFormDataRequest(endpoint, 'POST', formData);
  }
  const json = await makeRequest(endpoint, 'POST', instrument_config);
  return json;
}

function buildConfigFormData(config, audioFile) {
  const formData = new FormData();
  formData.append('name', config.name);
  formData.append('description', config.description);
  formData.append('settings', JSON.stringify(config.settings));
  formData.append('file', audioFile);
  return formData;
}

async function makeFormDataRequest(endpoint, method, formData) {
  const token = await getDjangoToken();
  if (!token) return {};

  const API = `${process.env.NEXT_PUBLIC_BACKEND_HOST}/api`;
  const url = `${API}/${endpoint}`;

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Token ${token}`,
    },
    body: formData,
  });

  assertResponse(response);
  return response.json();
}
// ---------------------------------------------------------------------------
// New-piece wizard (/api/piece-drafts/)
// ---------------------------------------------------------------------------

// Errors from the wizard API keep the status and parsed body, so the wizard
// can show validation messages and resolve save conflicts (409).
export class DraftApiError extends Error {
  constructor(status, data) {
    super(
      (data && (data.detail || JSON.stringify(data))) || `Request failed (${status})`,
    );
    this.status = status;
    this.data = data;
  }
}

// Only these sub-paths of /api/piece-drafts/ are ever requested, and a
// piece id must be a plain number, so a crafted id taken from the page URL
// (e.g. "../users") can't point an authenticated request anywhere else.
const DRAFT_ACTIONS = [
  '',
  'options',
  'contributors',
  'transpositions',
  'accompaniment',
  'samples',
  'submit',
  'withdraw',
];

function draftPath(id, action = '') {
  if (!DRAFT_ACTIONS.includes(action)) {
    throw new DraftApiError(400, { detail: `Unknown action ${action}` });
  }
  let path = '';
  if (id !== null) {
    const idString = `${id}`;
    if (!/^[1-9][0-9]*$/.test(idString)) {
      throw new DraftApiError(404, { detail: 'No such piece.' });
    }
    path = `${Number(idString)}/`;
  }
  return action ? `${path}${action}/` : path;
}

async function draftRequest(
  id,
  action = '',
  method = 'GET',
  body = null,
) {
  const path = draftPath(id, action);
  const token = await getDjangoToken();
  if (!token) throw new DraftApiError(401, { detail: 'Please sign in again.' });
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = { Authorization: `Token ${token}` };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_BACKEND_HOST}/api/piece-drafts/${path}`,
    {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : null,
    },
  );
  if (response.status === 204) return null;
  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    /* empty or non-JSON body */
  }
  if (!response.ok) throw new DraftApiError(response.status, data);
  return data;
}

export const getPieceDrafts = () => draftRequest(null);
export const getPieceDraft = (id) => draftRequest(id);
export const getPieceDraftOptions = () => draftRequest(null, 'options');
export const createPieceDraft = (details) =>
  draftRequest(null, '', 'POST', details);
export const updatePieceDraft = (id, details) =>
  draftRequest(id, '', 'PATCH', details);
export const deletePieceDraft = (id) => draftRequest(id, '', 'DELETE');
export const addPieceContributor = (id, username) =>
  draftRequest(id, 'contributors', 'POST', { username });
export const removePieceContributor = (id, username) =>
  draftRequest(id, 'contributors', 'DELETE', { username });

// items: [{ part_type, transposition, flatio, is_generated, base_updated_at }]
export const savePieceTranspositions = (id, items, { force = false } = {}) =>
  draftRequest(id, 'transpositions', 'POST', { items, force });

export function uploadPieceAccompaniment(id, file) {
  const form = new FormData();
  form.append('file', file);
  return draftRequest(id, 'accompaniment', 'POST', form);
}
export const removePieceAccompaniment = (id) =>
  draftRequest(id, 'accompaniment', 'DELETE');

export function uploadPieceSample(id, { partType, instrument, file }) {
  const form = new FormData();
  form.append('part_type', partType);
  if (instrument) form.append('instrument', instrument);
  form.append('file', file);
  return draftRequest(id, 'samples', 'POST', form);
}
export const removePieceSample = (id, { partType, instrument }) =>
  draftRequest(id, 'samples', 'DELETE', {
    part_type: partType,
    instrument: instrument || null,
  });

export const submitPieceDraft = (id) => draftRequest(id, 'submit', 'POST');
export const withdrawPieceDraft = (id) => draftRequest(id, 'withdraw', 'POST');
