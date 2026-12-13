import type { Key, NotationSource, Section, Song } from '../../domain/model/types';
import { renderToken } from '../../domain/music/render';
import { ChordChip } from '../../ui/components/ChordChip';
import { keyToName } from '../../ui/lib/keys';
import { useFitScreen } from './useFitScreen';
import styles from './PerformanceView.module.css';

export type PrimaryDisplay = NotationSource;

export interface PerformanceViewProps {
  song: Song;
  /** Tom de execução já transposto. */
  soundingKey: Key;
  /** Tom da seção já com a transposição do palco aplicada. */
  keyForSection: (section: Section) => Key;
  primaryDisplay: PrimaryDisplay;
}

export function PerformanceView({
  song,
  soundingKey,
  keyForSection,
  primaryDisplay,
}: PerformanceViewProps) {
  const { containerRef, contentRef, fontPx, fits } = useFitScreen({
    minFontPx: 20,
    maxFontPx: 30,
    stepPx: 1,
    remeasureKey: `${song.id}-${primaryDisplay}-${keyToName(soundingKey)}`,
  });

  const visibleSections = song.sections.filter((section) =>
    section.lines.some((line) => line.tokens.length > 0),
  );

  return (
    <div
      ref={containerRef}
      className={styles.viewport}
      data-overflow={!fits}
      role="region"
      aria-label={`${song.title} no modo palco`}
    >
      <div
        ref={contentRef}
        className={styles.content}
        style={{ fontSize: `${fontPx}px` }}
      >
        {!fits ? (
          <p className={styles.scrollHint} role="status">
            Música longa: role para ver o resto.
          </p>
        ) : null}
        {visibleSections.length === 0 ? (
          <p className={styles.empty}>
            Nenhuma seção com acordes ainda. Edite a música para adicionar.
          </p>
        ) : (
          visibleSections.map((section) => {
            const sectionKey = keyForSection(section);

            return (
              <section key={section.id} className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>{section.name}</h2>
                  {section.repeat && section.repeat > 1 ? (
                    <span className={styles.repeat}>{section.repeat}x</span>
                  ) : null}
                  {section.keyOverride ? (
                    <span className={styles.keyNote}>
                      tom {keyToName(sectionKey)}
                    </span>
                  ) : null}
                </div>

                {section.lines
                  .filter((line) => line.tokens.length > 0)
                  .map((line) => (
                    <div key={line.id} className={styles.line}>
                      {line.tokens.map((token) => {
                        const rendered = renderToken(token, {
                          key: sectionKey,
                          primaryDisplay,
                        });

                        return (
                          <ChordChip
                            key={token.id}
                            primary={rendered.primary}
                            secondary={rendered.secondary}
                            valid={token.valid}
                            warning={rendered.warning}
                            size="lg"
                          />
                        );
                      })}
                    </div>
                  ))}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
