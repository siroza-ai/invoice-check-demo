import test from 'node:test';
import assert from 'node:assert/strict';
import { getDocumentViewState, canApproveDocument, getExportableDocuments } from '../public/document-view.js';

test('AI 読み取り中は結果を隠し、一覧と件数を読み取り中にする', () => {
  assert.deepEqual(getDocumentViewState({ loading: true, reviewCount: 6 }), {
    showResults: false,
    listStatus: '読み取り中…',
    reviewStatus: '読み取り中',
    announcement: 'AI が読み取っています（10〜20秒ほどかかります）',
  });
});

test('読み取り完了後は通常の確認件数を表示する', () => {
  assert.deepEqual(getDocumentViewState({ loading: false, reviewCount: 2 }), {
    showResults: true,
    listStatus: '確認待ち（要確認2件）',
    reviewStatus: '要確認 2件',
    announcement: '読み取りが完了しました。結果を確認してください。',
  });
});

test('失敗書類はエラー表示になり結果と確認件数を隠す', () => {
  assert.deepEqual(getDocumentViewState({ error: true, errorMessage: '接続できませんでした' }), {
    showResults: false,
    listStatus: '読み取れませんでした',
    reviewStatus: '読み取れませんでした',
    announcement: '接続できませんでした',
  });
});

test('失敗書類は確認済みにできずCSVの対象から外れる', () => {
  const failed = { mode: 'error', approved: true };
  const good = { mode: 'ai', approved: true };
  assert.equal(canApproveDocument(failed), false);
  assert.deepEqual(getExportableDocuments([failed, good]), [good]);
});
