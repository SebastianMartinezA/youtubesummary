import type { TranscriptFailureReason } from '@transcript/types';

export interface SummaryUiStrings {
  summarizeVideo: string;
  chooseProvider: string;
  summarizeVideoHold: string;
  summarizeFromContextHold: string;
  transcriptUnavailable: string;
  checkingTranscript: string;
  transcriptReasonMessages: Record<TranscriptFailureReason, string>;
}

const STRINGS: Record<string, SummaryUiStrings> = {
  en: {
    summarizeVideo: 'Summarize Video',
    chooseProvider: 'Choose provider',
    summarizeVideoHold: 'Summarize Video (hold to choose provider)',
    summarizeFromContextHold: 'Summarize from video context (hold to choose provider)',
    transcriptUnavailable: 'Transcript unavailable for this video',
    checkingTranscript: 'Checking transcript...',
    transcriptReasonMessages: {
      'no-captions': 'No transcript or captions are available for this video',
      'track-missing': 'A transcript track exists, but YouTube did not expose a usable caption URL',
      'fetch-failed': 'The transcript exists, but it could not be loaded from YouTube',
      'pot-required': 'YouTube now requires a signed token for this caption track, and the transcript panel has no copy for it',
      'parse-failed': 'The transcript response was malformed and could not be read',
      'transcript-empty': 'The transcript was returned empty or unreadable'
    }
  },
  es: {
    summarizeVideo: 'Resumir video',
    chooseProvider: 'Elegir proveedor',
    summarizeVideoHold: 'Resumir video (mantener para elegir proveedor)',
    summarizeFromContextHold: 'Resumir con el contexto del video (mantener para elegir proveedor)',
    transcriptUnavailable: 'La transcripción no está disponible para este video',
    checkingTranscript: 'Revisando transcripción...',
    transcriptReasonMessages: {
      'no-captions': 'Este video no tiene subtítulos o transcripción disponibles',
      'track-missing': 'Existe una pista de transcripción, pero YouTube no expuso una URL utilizable',
      'fetch-failed': 'La transcripción existe, pero no se pudo cargar desde YouTube',
      'pot-required': 'YouTube ahora exige un token firmado para estos subtítulos, y el panel de transcripción no tiene copia',
      'parse-failed': 'La respuesta de la transcripción vino malformada y no se pudo leer',
      'transcript-empty': 'La transcripción llegó vacía o ilegible'
    }
  },
  pt: {
    summarizeVideo: 'Resumir vídeo',
    chooseProvider: 'Escolher provedor',
    summarizeVideoHold: 'Resumir vídeo (segure para escolher o provedor)',
    summarizeFromContextHold: 'Resumir com o contexto do vídeo (segure para escolher o provedor)',
    transcriptUnavailable: 'A transcrição não está disponível para este vídeo',
    checkingTranscript: 'Verificando transcrição...',
    transcriptReasonMessages: {
      'no-captions': 'Não há transcrição ou legendas disponíveis para este vídeo',
      'track-missing': 'Existe uma faixa de transcrição, mas o YouTube não expôs uma URL utilizável',
      'fetch-failed': 'A transcrição existe, mas não pôde ser carregada do YouTube',
      'pot-required': 'O YouTube agora exige um token assinado para esta legenda, e o painel de transcrição não tem cópia',
      'parse-failed': 'A resposta da transcrição veio malformada e não pôde ser lida',
      'transcript-empty': 'A transcrição retornou vazia ou ilegível'
    }
  },
  fr: {
    summarizeVideo: 'Resumer la video',
    chooseProvider: 'Choisir un fournisseur',
    summarizeVideoHold: 'Resumer la video (maintenir pour choisir le fournisseur)',
    summarizeFromContextHold: 'Resumer avec le contexte de la video (maintenir pour choisir le fournisseur)',
    transcriptUnavailable: 'La transcription n’est pas disponible pour cette video',
    checkingTranscript: 'Verification de la transcription...',
    transcriptReasonMessages: {
      'no-captions': 'Aucune transcription ou legende n’est disponible pour cette video',
      'track-missing': 'Une piste de transcription existe, mais YouTube n’a pas fourni d’URL exploitable',
      'fetch-failed': 'La transcription existe, mais elle n’a pas pu etre chargee depuis YouTube',
      'pot-required': 'YouTube exige desormais un jeton signe pour cette piste, et le panneau de transcription n’en a pas de copie',
      'parse-failed': 'La reponse de transcription etait invalide et n’a pas pu etre lue',
      'transcript-empty': 'La transcription etait vide ou illisible'
    }
  },
  de: {
    summarizeVideo: 'Video zusammenfassen',
    chooseProvider: 'Anbieter auswahlen',
    summarizeVideoHold: 'Video zusammenfassen (gedruckt halten, um den Anbieter zu wahlen)',
    summarizeFromContextHold: 'Mit Videokontext zusammenfassen (gedruckt halten, um den Anbieter zu wahlen)',
    transcriptUnavailable: 'Fur dieses Video ist kein Transkript verfugbar',
    checkingTranscript: 'Transkript wird gepruft...',
    transcriptReasonMessages: {
      'no-captions': 'Fur dieses Video sind keine Untertitel oder Transkripte verfugbar',
      'track-missing': 'Es gibt eine Transkriptspur, aber YouTube hat keine nutzbare URL geliefert',
      'fetch-failed': 'Das Transkript existiert, konnte aber nicht von YouTube geladen werden',
      'pot-required': 'YouTube verlangt für diese Spur jetzt ein signiertes Token, und das Transkript-Panel hat keine Kopie davon',
      'parse-failed': 'Die Transkriptantwort war fehlerhaft und konnte nicht gelesen werden',
      'transcript-empty': 'Das Transkript war leer oder unlesbar'
    }
  },
  it: {
    summarizeVideo: 'Riassumi video',
    chooseProvider: 'Scegli provider',
    summarizeVideoHold: 'Riassumi video (tieni premuto per scegliere il provider)',
    summarizeFromContextHold: 'Riassumi con il contesto del video (tieni premuto per scegliere il provider)',
    transcriptUnavailable: 'La trascrizione non e disponibile per questo video',
    checkingTranscript: 'Controllo trascrizione...',
    transcriptReasonMessages: {
      'no-captions': 'Per questo video non sono disponibili sottotitoli o trascrizione',
      'track-missing': 'Esiste una traccia di trascrizione, ma YouTube non ha fornito un URL utilizzabile',
      'fetch-failed': 'La trascrizione esiste, ma non e stato possibile caricarla da YouTube',
      'pot-required': 'YouTube ora richiede un token firmato per questa traccia e il pannello della trascrizione non ne ha una copia',
      'parse-failed': 'La risposta della trascrizione era malformata e non e stata letta',
      'transcript-empty': 'La trascrizione era vuota o illeggibile'
    }
  },
  ru: {
    summarizeVideo: 'Суммировать видео',
    chooseProvider: 'Выбрать провайдера',
    summarizeVideoHold: 'Суммировать видео (удерживайте, чтобы выбрать провайдера)',
    summarizeFromContextHold: 'Суммировать по контексту видео (удерживайте, чтобы выбрать провайдера)',
    transcriptUnavailable: 'Транскрипт для этого видео недоступен',
    checkingTranscript: 'Проверка транскрипта...',
    transcriptReasonMessages: {
      'no-captions': 'Для этого видео нет доступных субтитров или транскрипта',
      'track-missing': 'Трек транскрипта существует, но YouTube не отдал пригодный URL',
      'fetch-failed': 'Транскрипт существует, но его не удалось загрузить с YouTube',
      'pot-required': 'YouTube теперь требует подписанный токен для этой дорожки, а в панели расшифровки копии нет',
      'parse-failed': 'Ответ с транскриптом был поврежден и не удалось его прочитать',
      'transcript-empty': 'Транскрипт оказался пустым или нечитаемым'
    }
  },
  ja: {
    summarizeVideo: '動画を要約',
    chooseProvider: 'プロバイダーを選択',
    summarizeVideoHold: '動画を要約（長押しでプロバイダーを選択）',
    summarizeFromContextHold: '動画のコンテキストから要約（長押しでプロバイダーを選択）',
    transcriptUnavailable: 'この動画では文字起こしを利用できません',
    checkingTranscript: '文字起こしを確認中...',
    transcriptReasonMessages: {
      'no-captions': 'この動画では字幕または文字起こしを利用できません',
      'track-missing': '文字起こしトラックはありますが、YouTubeが利用可能なURLを公開していません',
      'fetch-failed': '文字起こしは存在しますが、YouTubeから読み込めませんでした',
      'pot-required': 'YouTube がこのトラックに署名付きトークンを要求するようになり、文字起こしパネルにコピーがありません',
      'parse-failed': '文字起こしの応答が壊れていて読み取れませんでした',
      'transcript-empty': '文字起こしが空か判読不能でした'
    }
  },
  ko: {
    summarizeVideo: '동영상 요약',
    chooseProvider: '제공업체 선택',
    summarizeVideoHold: '동영상 요약 (길게 눌러 제공업체 선택)',
    summarizeFromContextHold: '동영상 맥락으로 요약 (길게 눌러 제공업체 선택)',
    transcriptUnavailable: '이 동영상에는 자막 대본이 없습니다',
    checkingTranscript: '대본 확인 중...',
    transcriptReasonMessages: {
      'no-captions': '이 동영상에는 자막이나 대본이 없습니다',
      'track-missing': '대본 트랙은 있지만 YouTube가 사용 가능한 URL을 제공하지 않았습니다',
      'fetch-failed': '대본은 존재하지만 YouTube에서 불러오지 못했습니다',
      'pot-required': 'YouTube가 이 트랙에 서명된 토큰을 요구하며, 스크립트 패널에는 사본이 없습니다',
      'parse-failed': '대본 응답이 손상되어 읽을 수 없었습니다',
      'transcript-empty': '대본이 비어 있거나 읽을 수 없었습니다'
    }
  },
  zh: {
    summarizeVideo: '总结视频',
    chooseProvider: '选择提供商',
    summarizeVideoHold: '总结视频（长按以选择提供商）',
    summarizeFromContextHold: '根据视频上下文总结（长按以选择提供商）',
    transcriptUnavailable: '此视频没有可用的字幕文本',
    checkingTranscript: '正在检查字幕文本...',
    transcriptReasonMessages: {
      'no-captions': '此视频没有可用的字幕或文字稿',
      'track-missing': '存在文字稿轨道，但 YouTube 没有提供可用链接',
      'fetch-failed': '文字稿存在，但无法从 YouTube 加载',
      'pot-required': 'YouTube 现在要求该字幕轨提供签名令牌，而转录面板中没有可用副本',
      'parse-failed': '文字稿响应格式损坏，无法读取',
      'transcript-empty': '文字稿为空或无法识别'
    }
  }
};

export function getSummaryUiStrings(locale = globalThis.navigator?.language): SummaryUiStrings {
  const languageCode = resolveLanguageCode(locale);
  return STRINGS[languageCode] ?? STRINGS.en!;
}

export function getTranscriptUnavailableMessage(
  locale: string | undefined,
  reason: TranscriptFailureReason | null | undefined
) {
  const strings = getSummaryUiStrings(locale);
  if (!reason) {
    return strings.transcriptUnavailable;
  }

  return strings.transcriptReasonMessages[reason] ?? strings.transcriptUnavailable;
}

function resolveLanguageCode(locale = '') {
  return locale.split(/[-_]/)[0]?.toLowerCase() || 'en';
}
