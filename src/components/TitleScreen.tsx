import React, { useState } from 'react';
import { SPECIES_BIOLOGY, SPECIES_IDS } from '../sim/multifaction';
import type {
  BiomeDiversityPreset,
  MapSizePreset,
  OpponentDistributionMode,
  ResourceDistributionMode,
  ResourceRichnessPreset,
  SpeciesId,
  WorldGenConfig,
} from '../sim/types';
import { MAP_SIZE_HALF_BY_PRESET } from '../sim/physicalEconomy';

interface TitleScreenProps {
  onStart: (config?: WorldGenConfig) => void;
  hasSavedWorld: boolean;
  onContinue: () => void;
}

const DIST_MODES: Array<{ id: OpponentDistributionMode; label: string; hint: string }> = [
  { id: 'max_diversity', label: 'Макс. разнообразие', hint: 'Старается представить все 4 вида' },
  { id: 'mixed', label: 'Смешанный', hint: 'Минимум 2 других вида, затем случайно' },
  { id: 'random_repeats', label: 'Случайные повторы', hint: 'Допускаются несколько фракций одного вида' },
  { id: 'pure_random', label: 'Чистый случайный', hint: 'Полностью независимый жребий' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  hasSavedWorld,
  onContinue,
}) => {
  const [setupOpen, setSetupOpen] = useState(false);
  const [playerSpecies, setPlayerSpecies] = useState<SpeciesId | 'random'>('random');
  const [opponentCount, setOpponentCount] = useState<number>(3);
  const [distributionMode, setDistributionMode] = useState<OpponentDistributionMode>('max_diversity');
  const [seedInput, setSeedInput] = useState<string>('20261224');
  const [mapSizePreset, setMapSizePreset] = useState<MapSizePreset>('medium');
  const [customMapHalf, setCustomMapHalf] = useState<number>(1520);
  const [resourceRichness, setResourceRichness] = useState<ResourceRichnessPreset>('standard');
  const [biomeDiversity, setBiomeDiversity] = useState<BiomeDiversityPreset>('standard');
  const [resourceDistribution, setResourceDistribution] = useState<ResourceDistributionMode>('heterogeneous');

  const selectedBio = playerSpecies === 'random' ? null : SPECIES_BIOLOGY[playerSpecies];

  const handleLaunch = () => {
    const parsedSeed = parseInt(seedInput.trim(), 10);
    onStart({
      playerSpecies,
      opponentCount,
      distributionMode,
      seed: Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : undefined,
      mapSizePreset,
      customMapHalf: mapSizePreset === 'custom' ? customMapHalf : undefined,
      resourceRichness,
      biomeDiversity,
      resourceDistribution,
      noCentralStart: true,
    });
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(125deg, rgba(16,18,16,0.78) 0%, rgba(16,18,16,0.34) 48%, rgba(16,18,16,0.10) 100%)',
      }}
    >
      {/* Upper-left calm negative-space lockup over live 3D misty castle tour */}
      <div className="flex flex-col lg:flex-row lg:items-start gap-5 pointer-events-auto max-w-6xl">
        <div className="max-w-lg pt-2 shrink-0">
          <svg
            viewBox="0 0 380 96"
            className="w-64 md:w-[320px] h-auto mb-4"
            aria-label="RZX WORLD"
            role="img"
          >
            <g transform="translate(2, 10)">
              <path
                d="M28 4 L52 14 L52 44 C52 59 40 69 28 74 C16 69 4 59 4 44 L4 14 Z"
                fill="rgba(22,24,20,0.85)"
                stroke="#c8b48a"
                strokeWidth="2"
              />
              <path
                d="M16 48 L16 28 L20 28 L20 33 L24 33 L24 28 L32 28 L32 33 L36 33 L36 28 L40 28 L40 48 Z"
                fill="#ede4d0"
              />
              <rect x="25" y="38" width="6" height="10" rx="2" fill="#d98a36" />
              <circle cx="28" cy="18" r="2.6" fill="#d98a36" />
            </g>
            <text
              x="72"
              y="50"
              fill="#ede4d0"
              fontFamily="Cinzel, Georgia, serif"
              fontSize="40"
              fontWeight="700"
              letterSpacing="4"
            >
              RZX WORLD
            </text>
            <line x1="72" y1="62" x2="348" y2="62" stroke="#c8b48a" strokeOpacity="0.45" strokeWidth="1" />
            <text
              x="73"
              y="81"
              fill="#c8b48a"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="12.5"
              letterSpacing="1.8"
            >
              Автономная искусственная реальность
            </text>
          </svg>

          <div className="flex flex-wrap items-center gap-2.5 mt-1">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                handleLaunch();
              }}
              className="px-6 py-2.5 text-sm font-semibold tracking-wide transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap"
              style={{
                backgroundColor: '#d98a36',
                color: '#171612',
                borderRadius: '4px',
                outlineColor: '#ede4d0',
              }}
            >
              Войти в мир
            </button>

            <button
              type="button"
              data-testid="toggle-new-game-setup"
              onClick={(e) => {
                e.currentTarget.blur();
                setSetupOpen((v) => !v);
              }}
              className="px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: setupOpen ? 'rgba(217,138,54,0.22)' : 'rgba(26,28,24,0.88)',
                color: '#ede4d0',
                border: `1px solid ${setupOpen ? 'rgba(217,138,54,0.68)' : 'rgba(200,180,138,0.4)'}`,
                borderRadius: '4px',
              }}
            >
              {setupOpen ? 'Скрыть настройку' : 'Настроить мир'}
            </button>

            {hasSavedWorld && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onContinue();
                }}
                className="px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'rgba(26,28,24,0.88)',
                  color: '#ede4d0',
                  border: '1px solid rgba(200,180,138,0.4)',
                  borderRadius: '4px',
                }}
              >
                Продолжить
              </button>
            )}
          </div>

          <div
            className="mt-3 text-[11px] font-mono-num tracking-wide"
            style={{ color: 'rgba(237,228,208,0.78)', textShadow: '0 1px 2px rgba(0,0,0,0.7)' }}
          >
            Вид: {playerSpecies === 'random' ? 'Случайный (симметричный старт)' : SPECIES_BIOLOGY[playerSpecies].nameRu}
            {' · '}Противники: {opponentCount}
            {' · '}без центрального замка
            {' · '}{DIST_MODES.find((m) => m.id === distributionMode)?.label}
          </div>
        </div>

        {/* Collapsible New Game multifaction configuration drawer */}
        {setupOpen && (
          <div
            data-testid="new-game-setup-panel"
            className="w-full max-w-[540px] rounded p-4 text-[#ede4d0] space-y-3.5 max-h-[78vh] overflow-y-auto"
            style={{
              backgroundColor: 'rgba(18,20,17,0.94)',
              border: '1px solid rgba(200,180,138,0.34)',
            }}
          >
            <div className="flex items-center justify-between border-b border-[#c8b48a]/20 pb-2">
              <div className="font-display text-sm tracking-wider text-[#ede4d0]">
                ПАРАМЕТРЫ НОВОЙ ИГРЫ
              </div>
              <div className="text-[10px] text-[#c8b48a]">Биология ≠ культура ≠ организация</div>
            </div>

            {/* Player species selection */}
            <div>
              <div className="text-[11px] text-[#c8b48a] uppercase tracking-wider mb-1.5">
                Биологический вид игрока
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SPECIES_IDS.map((sp) => {
                  const bio = SPECIES_BIOLOGY[sp];
                  const active = playerSpecies === sp;
                  return (
                    <button
                      key={sp}
                      type="button"
                      data-species-btn={sp}
                      onClick={() => setPlayerSpecies(sp)}
                      className="px-2 py-2 rounded text-center cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'rgba(217,138,54,0.22)' : 'rgba(30,32,27,0.85)',
                        border: `1px solid ${active ? bio.tintHex : 'rgba(200,180,138,0.2)'}`,
                        color: '#ede4d0',
                      }}
                    >
                      <div
                        className="w-2.5 h-2.5 rounded-full mx-auto mb-1"
                        style={{ backgroundColor: bio.tintHex }}
                      />
                      <div className="text-[11px] font-medium leading-tight">{bio.nameRu}</div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-species-btn="random"
                  onClick={() => setPlayerSpecies('random')}
                  className="px-2 py-2 rounded text-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: playerSpecies === 'random' ? 'rgba(217,138,54,0.22)' : 'rgba(30,32,27,0.85)',
                    border: `1px solid ${playerSpecies === 'random' ? '#d98a36' : 'rgba(200,180,138,0.2)'}`,
                    color: '#ede4d0',
                  }}
                >
                  <div className="text-xs font-mono-num mb-0.5 text-[#d98a36]">?</div>
                  <div className="text-[11px] font-medium leading-tight">Случайно</div>
                </button>
              </div>
            </div>

            {/* Species physiology preview */}
            <div
              className="rounded p-3 text-xs space-y-2"
              style={{
                backgroundColor: 'rgba(28,30,25,0.88)',
                border: '1px solid rgba(200,180,138,0.18)',
              }}
            >
              {selectedBio ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-[13px]" style={{ color: selectedBio.tintHex }}>
                      {selectedBio.nameRu}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#c8b48a]">
                      HP {selectedBio.maxHp} · Урон {selectedBio.damage} · Скор. {Math.round(selectedBio.speedMult * 100)}%
                      {' · '}{selectedBio.usesRegularHunger ? `Пища ${Math.round(selectedBio.foodRateMult * 100)}%` : 'Без голода'}
                    </span>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#ede4d0]/85">{selectedBio.descriptionRu}</p>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[10.5px]">
                    <div>
                      <div className="text-[#9ec39e] mb-0.5">Особенности:</div>
                      {selectedBio.traitsRu.map((t) => (
                        <div key={t} className="text-[#ede4d0]/80">• {t}</div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[#d99375] mb-0.5">Ограничения:</div>
                      {selectedBio.limitsRu.map((l) => (
                        <div key={l} className="text-[#ede4d0]/80">• {l}</div>
                      ))}
                    </div>
                  </div>
                  <div className="text-[10px] text-[#c8b48a]/85 pt-1 border-t border-[#c8b48a]/15">
                    Поведение общества не фиксировано: культура и организация меняются под влиянием истории и RZX.
                  </div>
                </>
              ) : (
                <div className="text-[11.5px] text-[#ede4d0]/85">
                  Случайный вид будет выбран при генерации мира из числа Людей, Нежити, Орков и Эльфов по указанному seed.
                </div>
              )}
            </div>

            {/* Opponents count & distribution mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#c8b48a] mb-1">
                  <span>Противники (фракции ИИ)</span>
                  <span className="font-mono-num text-[#ede4d0] font-semibold">{opponentCount}</span>
                </div>
                <input
                  type="range"
                  data-testid="opponents-slider"
                  min={0}
                  max={8}
                  step={1}
                  value={opponentCount}
                  onChange={(e) => setOpponentCount(Number(e.target.value))}
                  className="w-full accent-[#d98a36] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono-num text-[#c8b48a]/70">
                  <span>0</span>
                  <span>4</span>
                  <span>8</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#c8b48a] mb-1">
                  Seed мира (воспроизводимость)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 outline-none focus:border-[#d98a36]"
                  />
                  <button
                    type="button"
                    onClick={() => setSeedInput(String(Math.floor(100000 + Math.random() * 899999)))}
                    className="px-2.5 py-1.5 text-[11px] rounded bg-[#252721] text-[#c8b48a] border border-[#c8b48a]/25 cursor-pointer hover:text-[#ede4d0]"
                  >
                    Новый
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[11px] text-[#c8b48a] uppercase tracking-wider mb-1.5">
                Распределение видов противников
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DIST_MODES.map((dm) => {
                  const active = distributionMode === dm.id;
                  return (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() => setDistributionMode(dm.id)}
                      className="text-left px-2.5 py-1.5 rounded cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'rgba(217,138,54,0.2)' : 'rgba(30,32,27,0.85)',
                        border: `1px solid ${active ? '#d98a36' : 'rgba(200,180,138,0.2)'}`,
                      }}
                    >
                      <div className="text-[11px] font-medium text-[#ede4d0]">{dm.label}</div>
                      <div className="text-[9.5px] text-[#c8b48a]/80">{dm.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Physical Map Size & Resource Ecology Settings */}
            <div className="pt-2 border-t border-[#c8b48a]/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] text-[#c8b48a] uppercase tracking-wider">
                  Размер карты и физические ресурсы
                </div>
                <span className="text-[10px] font-mono-num text-[#9ec39e]">
                  ±{mapSizePreset === 'custom' ? customMapHalf : MAP_SIZE_HALF_BY_PRESET[mapSizePreset]}м
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {([
                  ['tiny', 'Крошеч.'],
                  ['small', 'Малая'],
                  ['medium', 'Средняя'],
                  ['large', 'Большая'],
                  ['custom', 'Своя'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMapSizePreset(id)}
                    className="px-1.5 py-1.5 rounded text-[10.5px] cursor-pointer"
                    style={{
                      backgroundColor: mapSizePreset === id ? 'rgba(217,138,54,0.22)' : 'rgba(30,32,27,0.85)',
                      border: `1px solid ${mapSizePreset === id ? '#d98a36' : 'rgba(200,180,138,0.2)'}`,
                      color: '#ede4d0',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mapSizePreset === 'custom' && (
                <div>
                  <input
                    type="range"
                    min={600}
                    max={7600}
                    step={80}
                    value={customMapHalf}
                    onChange={(e) => setCustomMapHalf(Number(e.target.value))}
                    className="w-full accent-[#d98a36] cursor-pointer"
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[10px] text-[#c8b48a] space-y-1">
                  <span>Насыщенность</span>
                  <select
                    value={resourceRichness}
                    onChange={(e) => setResourceRichness(e.target.value as ResourceRichnessPreset)}
                    className="w-full px-2 py-1 rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 text-[11px]"
                  >
                    <option value="scarce">Бедная</option>
                    <option value="low">Низкая</option>
                    <option value="standard">Стандарт</option>
                    <option value="rich">Богатая</option>
                    <option value="very_rich">Очень богатая</option>
                  </select>
                </label>
                <label className="text-[10px] text-[#c8b48a] space-y-1">
                  <span>Биомы</span>
                  <select
                    value={biomeDiversity}
                    onChange={(e) => setBiomeDiversity(e.target.value as BiomeDiversityPreset)}
                    className="w-full px-2 py-1 rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 text-[11px]"
                  >
                    <option value="low">Низкое</option>
                    <option value="standard">Стандарт</option>
                    <option value="high">Высокое</option>
                    <option value="very_high">Максимальное</option>
                  </select>
                </label>
                <label className="text-[10px] text-[#c8b48a] space-y-1">
                  <span>Распределение</span>
                  <select
                    value={resourceDistribution}
                    onChange={(e) => setResourceDistribution(e.target.value as ResourceDistributionMode)}
                    className="w-full px-2 py-1 rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 text-[11px]"
                  >
                    <option value="uniform">Равномерное</option>
                    <option value="specialized">Специализация</option>
                    <option value="heterogeneous">Неоднородное</option>
                    <option value="procedural">Процедурное</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Single flat, borderless bottom control hint line */}
      <div
        className="text-xs md:text-[13px] tracking-wide"
        style={{
          color: 'rgba(237,228,208,0.82)',
          textShadow: '0 1px 3px rgba(0,0,0,0.75)',
        }}
      >
        WASD — движение · Мышь (зажать) — обзор · Клик по жителю — осмотр · I — инспектор · P — пауза
      </div>
    </div>
  );
};
