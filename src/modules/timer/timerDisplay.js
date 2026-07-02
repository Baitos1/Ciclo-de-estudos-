// ============================================================
// COMPONENTE: TimerDisplay — anel circular de progresso + tempo
// ============================================================

import { formatTime } from '../../utils/index.js';

/**
 * Cria o display circular do cronômetro.
 * @param {object} opts - { size, color }
 * @returns {{ el: HTMLElement, update: (state) => void }}
 */
export function createTimerDisplay({ size = 260, color = '#6366f1' } = {}) {
  const strokeWidth = 10;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const cx = size / 2;

  const wrapper = document.createElement('div');
  wrapper.style.cssText = `
    position: relative; width: ${size}px; height: ${size}px;
    margin: 0 auto; display: flex; align-items: center; justify-content: center;
  `;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.style.transform = 'rotate(-90deg)';
  svg.style.display = 'block';

  const bgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  bgCircle.setAttribute('cx', cx);
  bgCircle.setAttribute('cy', cx);
  bgCircle.setAttribute('r', r);
  bgCircle.setAttribute('fill', 'none');
  bgCircle.setAttribute('stroke', 'var(--border-default)');
  bgCircle.setAttribute('stroke-width', strokeWidth);

  const fgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  fgCircle.setAttribute('cx', cx);
  fgCircle.setAttribute('cy', cx);
  fgCircle.setAttribute('r', r);
  fgCircle.setAttribute('fill', 'none');
  fgCircle.setAttribute('stroke', color);
  fgCircle.setAttribute('stroke-width', strokeWidth);
  fgCircle.setAttribute('stroke-linecap', 'round');
  fgCircle.setAttribute('stroke-dasharray', circumference);
  fgCircle.setAttribute('stroke-dashoffset', circumference);
  fgCircle.style.transition = 'stroke-dashoffset 0.3s linear, stroke 0.3s ease';

  svg.appendChild(bgCircle);
  svg.appendChild(fgCircle);

  const center = document.createElement('div');
  center.style.cssText = `
    position: absolute; display: flex; flex-direction: column;
    align-items: center; justify-content: center; text-align: center;
    gap: 4px; padding: 0 16px;
  `;

  const timeLabel = document.createElement('div');
  timeLabel.style.cssText = `
    font-family: var(--font-mono); font-size: ${Math.round(size * 0.155)}px;
    font-weight: 600; color: var(--text-primary);
    font-variant-numeric: tabular-nums; letter-spacing: -0.02em;
  `;
  timeLabel.textContent = '00:00';

  const statusLabel = document.createElement('div');
  statusLabel.style.cssText = `
    font-size: 13px; color: var(--text-muted); font-weight: 500;
  `;
  statusLabel.textContent = 'Pronto para começar';

  const overtimeLabel = document.createElement('div');
  overtimeLabel.style.cssText = `
    font-size: 12px; color: var(--warning); font-weight: 600; display: none;
  `;

  center.appendChild(timeLabel);
  center.appendChild(statusLabel);
  center.appendChild(overtimeLabel);

  wrapper.appendChild(svg);
  wrapper.appendChild(center);

  /**
   * Atualiza o display com base no estado do timer.
   * @param {{ elapsedSeconds: number, plannedSeconds: number, mode: string, isOvertime: boolean }} state
   */
  function update(state) {
    const { elapsedSeconds, plannedSeconds, mode, isOvertime } = state;

    // Tempo mostrado: contagem regressiva normal, ou contagem progressiva no overtime
    if (isOvertime) {
      const extra = elapsedSeconds - plannedSeconds;
      timeLabel.textContent = '+' + formatTime(extra);
      timeLabel.style.color = 'var(--warning)';
      overtimeLabel.style.display = 'block';
      overtimeLabel.textContent = `Tempo previsto concluído`;
    } else {
      const remaining = Math.max(0, plannedSeconds - elapsedSeconds);
      timeLabel.textContent = formatTime(remaining);
      timeLabel.style.color = 'var(--text-primary)';
      overtimeLabel.style.display = 'none';
    }

    // Progresso do anel (cap em 100% mesmo em overtime, com cor de aviso)
    const progress = plannedSeconds > 0 ? Math.min(1, elapsedSeconds / plannedSeconds) : 0;
    const offset = circumference - progress * circumference;
    fgCircle.setAttribute('stroke-dashoffset', offset);
    fgCircle.setAttribute('stroke', isOvertime ? 'var(--warning)' : color);

    const statusTextMap = {
      idle: 'Pronto para começar',
      running: 'Estudando...',
      paused: 'Pausado',
      finished: 'Concluído',
    };
    statusLabel.textContent = statusTextMap[mode] ?? '';

    // Pulso sutil quando rodando
    wrapper.classList.toggle('timer-pulse', mode === 'running');
  }

  return { el: wrapper, update, setColor: (c) => { fgCircle.setAttribute('stroke', c); } };
}
