import styles from './RenderErrorOverlay.module.css';

export type RenderErrorKind = 'webgl' | 'generic';

interface IRenderErrorOverlayProps {
  kind: RenderErrorKind;
  /** Raw error message for the generic card (rendered as inert text). */
  errorText?: string | null;
}

/**
 * Shown instead of an endless loader when PixiJS cannot initialize
 * rendering (WebGL unavailable) or the lake fails to load. Dark card over
 * the game viewport; the only way out is a full page reload, which is
 * also what re-enables hardware acceleration after a settings change.
 */
export function RenderErrorOverlay({
  kind,
  errorText,
}: IRenderErrorOverlayProps) {
  const reload = () => window.location.reload();

  return (
    <div className={styles.overlay} role="alert">
      <div className={styles.card}>
        {kind === 'webgl' ? (
          <>
            <h2 className={styles.title}>
              Не удалось запустить графику (WebGL недоступен)
            </h2>
            <p className={styles.text}>
              Браузер отключил аппаратное ускорение или не поддерживает WebGL —
              без него игра не может отрисовать озеро. Попробуйте:
            </p>
            <ol className={styles.steps}>
              <li>
                Включи аппаратное ускорение в настройках браузера (Chrome/Edge:{' '}
                <em>Настройки → Система → Использовать аппаратное ускорение</em>
                ) и перезапусти его.
              </li>
              <li>
                Попробуй открыть игру в другом браузере (Chrome, Firefox, Edge).
              </li>
              <li>
                Если игра открыта с телефона или через VPN/антидетект — отключи
                строгую блокировку WebGL.
              </li>
            </ol>
            <button type="button" className={styles.button} onClick={reload}>
              Попробовать снова
            </button>
          </>
        ) : (
          <>
            <h2 className={styles.title}>Не удалось загрузить озеро</h2>
            {errorText && <p className={styles.errorText}>{errorText}</p>}
            <p className={styles.text}>
              Что-то пошло не так при загрузке. Обновите страницу — обычно этого
              достаточно.
            </p>
            <button type="button" className={styles.button} onClick={reload}>
              Обновить страницу
            </button>
          </>
        )}
      </div>
    </div>
  );
}
