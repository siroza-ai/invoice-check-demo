export function getDocumentViewState({ loading, error = false, errorMessage = '読み取れませんでした。', reviewCount = 0, approved = false }) {
  if (loading) {
    return {
      showResults: false,
      listStatus: '読み取り中…',
      reviewStatus: '読み取り中',
      announcement: 'AI が読み取っています（10〜20秒ほどかかります）',
    };
  }
  if (error) {
    return {
      showResults: false,
      listStatus: '読み取れませんでした',
      reviewStatus: '読み取れませんでした',
      announcement: errorMessage,
    };
  }
  return {
    showResults: true,
    listStatus: approved ? '確認済み' : `確認待ち（要確認${reviewCount}件）`,
    reviewStatus: approved ? '確認済み' : `要確認 ${reviewCount}件`,
    announcement: '読み取りが完了しました。結果を確認してください。',
  };
}

export function canApproveDocument(doc) {
  return doc?.mode !== 'error';
}

export function getExportableDocuments(docs) {
  return docs.filter(doc => doc.approved && canApproveDocument(doc));
}
