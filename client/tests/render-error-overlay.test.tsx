import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RenderErrorOverlay } from '@/components/GameCanvas/RenderErrorOverlay';

import { button, find, render, setUpPage } from './helpers';

setUpPage();

const pageText = () => document.body.textContent ?? '';

describe('RenderErrorOverlay', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('explains how to bring WebGL back', () => {
    render(<RenderErrorOverlay kind="webgl" />);

    expect(pageText()).toContain('Не удалось запустить графику');
    expect(pageText()).toContain('WebGL недоступен');
    expect(pageText()).toContain('аппаратное ускорение');
    expect(pageText()).toContain('другом браузере');
    expect(pageText()).toContain('VPN/антидетект');
  });

  it('shows the raw error for a generic failure', () => {
    render(
      <RenderErrorOverlay kind="generic" errorText="background.webp is gone" />,
    );

    expect(pageText()).toContain('Не удалось загрузить озеро');
    expect(pageText()).toContain('background.webp is gone');
    expect(button('Обновить страницу')).toBeTruthy();
  });

  it('reloads the page from the retry button', () => {
    const reload = vi.fn();
    Object.defineProperty(window.location, 'reload', {
      value: reload,
      configurable: true,
    });

    render(<RenderErrorOverlay kind="webgl" />);
    act(() => button('Попробовать снова')?.click());
    expect(reload).toHaveBeenCalledTimes(1);
    expect(find('h2')).toBeTruthy();
  });
});
