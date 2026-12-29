export function chooseLanguage(search, browserLanguage) {
  const requested = new URLSearchParams(search).get('lang');
  return requested === 'ko' || requested === 'en' ? requested
    : /^ko(?:-|$)/i.test(browserLanguage) ? 'ko' : 'en';
}

const translations = {
  '다시 읽지 않는 가정통신문': 'School Notice Changes',
  '본문 바로가기': 'Skip to main content',
  '원래 공지와 수정 공지를 붙여 넣으면, 우리 아이 학년·반 변경부터 볼 수 있습니다. 전교 공통 및 기타 변경이 이어지며, 다른 학년 변경은 펼쳐서 볼 수 있습니다.': 'Paste the original and revised notices to see changes that mention your child’s grade or class first. Schoolwide and other changes follow. Expand changes for other grades to read them.',
  '결과로 건너뛰기': 'Skip to results',
  '두 판 입력': 'Enter both notices',
  '비교할 수 없음': 'Unable to compare',
  '비교를 끝내지 못했습니다. 다시 시도해 주세요.': 'Unable to complete the comparison. Please try again.',
  '원문 붙여넣기': 'Paste original notice',
  '수정본 붙여넣기': 'Paste revised notice',
  '원문 PDF에서 불러오기': 'Import from PDF (original notice)',
  '수정본 PDF에서 불러오기': 'Import from PDF (revised notice)',
  'PDF에서 불러오기': 'Import from PDF',
  '학년': 'Grade',
  '선택': 'Select',
  '반': 'Class',
  '두 판 비교': 'Compare notices',
  '예시 불러오기': 'Load an example',
  '입력으로 돌아가기': 'Return to inputs',
  '입력한 공지는 이 페이지의 브라우저 메모리에서만 비교합니다.': 'Notices are compared locally in this page’s browser memory.',
  '원문': 'Original',
  '수정본': 'Revised',
  '변경 카드로 돌아가기': 'Return to change card',
  '비교 결과': 'Comparison results',
  '문장이나 구간이 너무 많거나 너무 깁니다.': 'Too many sentences or one or more sentences are too long.',
  '1학년부터 6학년 중에서 선택해 주세요.': 'Choose Kindergarten or Grade 1 through Grade 6.',
  '반을 입력해 주세요. 반은 1 이상의 정수입니다.': 'Enter a class number of 1 or greater.',
  '글을 입력해 주세요. 두 판은 각각 24,000자까지 입력할 수 있습니다.': 'Enter notice text. Each version may contain up to 24,000 characters.',
  '다시 비교해 주세요': 'Compare again',
  '이 PDF에서 글자를 읽지 못했습니다. 글을 복사해 붙여 넣어 주세요': 'Unable to read text from this PDF. Please copy and paste the text.',
  '바뀜: ': 'Changed: ',
  '조건 있음': 'Conditional',
  '대상이 적혀 있지 않음': 'Audience unspecified',
  '누구를 위한 내용인지 확인되지 않음': 'Not confirmed who this is for',
  '선택한 학년·반을 언급하는 변경': 'Changes that mention your grade or class',
  '다른 학생에 관한 내용도 있을 수 있으므로 카드 전체를 확인해 주세요.': 'Some details may be about other students, so check the whole card.',
  '확인할 기타 변경': 'Other changes to check',
  '전교 공통 변경과 앱이 대상을 확인하지 못한 변경이 포함됩니다. 우리 아이에게 해당하는 내용도 있을 수 있습니다.': 'These include schoolwide changes and changes where the app could not tell who they are for. Some may apply to your child.',
  '선택한 학년·반을 언급하는 변경 문장이 없습니다': 'No changed sentence mentions your grade or class',
  '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 기타 변경을 확인해 주세요.': 'This does not mean nothing changed for your child. Check the other changes below.',
  '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 확인해 주세요.': 'This does not mean nothing changed for your child. Check the changes for other grades below.',
  '해당 판에 대응 문장 없음': 'No corresponding sentence in this version',
  '근거 문장': 'source sentence',
  '다른 학년 원래 공지': 'Other grades – original notice',
  '다른 학년 수정 공지': 'Other grades – revised notice',
  '표시할 근거 없음': 'No source evidence to display',
  '우리 아이 학년·반 변경': 'Changes for your child’s grade and class',
  '우리 아이 학년·반으로 확인된 변경 없음': 'No change confirmed for your grade or class',
  '해당하는 변경이 없다는 뜻은 아닙니다. 아래 변경도 확인해 주세요.': 'This does not mean nothing changed for your child. Check the changes below.',
  '해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 펼쳐 확인해 주세요.': 'This does not mean nothing changed for your child. Expand the changes for other grades below and check them.',
  '전교 공통 및 기타 변경': 'Schoolwide and other changes',
  '다른 학년 변경': 'Changes for other grades',
  '바뀐 문장 묶음': 'Changed sentence group',
  '기본으로 표시할 변경이 없습니다.': 'No changes in the default view.',
  '바뀐 문장을 찾지 못했습니다.': 'No changed sentences found.',
  '비교 중': 'Comparing',
};

export function messages(language) {
  const en = language === 'en';
  const t = (key) => en ? translations[key] ?? key : key;
  return {
    t,
    count: (key, n) => en ? (key === '바뀐 문장 묶음' ? n + ' changed sentence group' + (n === 1 ? '' : 's') : t(key) + ' (' + n + ')') : key + ' ' + n + '개',
    example: (n) => en ? 'Example ' + n : '예시 ' + n,
    loadExample: (n) => en ? 'Load example ' + n : '예시 ' + n + ' 불러오기',
    pdfLoaded: (pages, chars) => en ? 'Imported ' + chars + ' characters from ' + pages + ' page(s)' : pages + '쪽에서 글자 ' + chars + '자를 불러왔습니다',
    kindergarten: en ? 'Kindergarten' : '유치원',
  };
}

export function localizePage(document, language, url) {
  const { t, kindergarten } = messages(language);
  document.documentElement.lang = language;
  document.title = t(document.title);
  // Only static UI leaf nodes are translated here. Notice contents and evidence
  // never enter the translation dictionary.
  for (const node of document.querySelectorAll('h1, header p, .site-skip, #skip-to-results, #inputs, #error-title, #general-error, label, .pdf-button, option, .primary, #example-label, #back-to-inputs, footer p')) {
    if (node.childElementCount) continue;
    const value = node.textContent.trim();
    node.textContent = language === 'en' && /^[1-6]학년$/.test(value) ? 'Grade ' + value[0] : t(value);
    if (node.hasAttribute('aria-label')) node.setAttribute('aria-label', t(node.getAttribute('aria-label')));
  }
  const option = document.createElement('option');
  option.value = '0';
  option.textContent = kindergarten;
  document.getElementById('grade').options[0].after(option);
  const link = document.getElementById('language-switch');
  const other = language === 'en' ? 'ko' : 'en';
  const target = new URL(url);
  target.searchParams.set('lang', other);
  link.href = target.href;
  link.lang = other;
  link.hreflang = other;
  link.textContent = other === 'ko' ? '한국어' : 'English';
}
