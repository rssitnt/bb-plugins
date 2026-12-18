# BB Plugins (RU & Fallback)

Штатный каталог внешних плагинов (BB Marketplace) для чистого BB 0.52+ — без патчей ядра BB, без ZIP-архивов и с автоматической проверкой обновлений.

## Плагины в каталоге

| Плагин | Версия | Назначение |
| --- | --- | --- |
| **Ошибки на русском** (`ru-errors`) | `0.4.1` | Переводит технические ошибки чата и всплывающие уведомления об ошибках на понятный русский язык, оставляя детали в кнопке «Подробности». |
| **Автосмена модели** (`model-fallback`) | `0.1.3` | При сбое ответа автоматически переключает чат на следующую доступную модель из вашей цепочки и повторяет отправку. |
| **Настройка интерфейса** (`hide-mode-menus`) | `0.5.0` | Позволяет скрыть лишние элементы окна, боковой панели, редактора и заголовка чата без изменения режимов доступа. |
| **Реальная модель** (`actual-model-banner`) | `0.1.3` | Показывает над полем ввода предупреждение, когда провайдер bb-harness фактически отвечает резервной моделью из автопереброса. |

## Установка через интерфейс BB

1. Откройте **Настройки → Plugin marketplaces** (Магазины плагинов).
2. Нажмите **Add marketplace** и вставьте одну из ссылок:
   - `git:github.com/rssitnt/bb-plugins@main` *(рекомендуется)*
   - или `https://raw.githubusercontent.com/rssitnt/bb-plugins/main/marketplace.json`
3. Найдите нужные плагины в магазине BB и нажмите **Install**.

## Установка через терминал (одна копипаста)

```sh
bb marketplace add git:github.com/rssitnt/bb-plugins@main
bb plugin install ru-errors@rssitnt-plugins --yes
bb plugin install model-fallback@rssitnt-plugins --yes
bb plugin install hide-mode-menus@rssitnt-plugins --yes
bb plugin install actual-model-banner@rssitnt-plugins --yes
```

## Обновление плагинов

- В интерфейсе BB: **Settings → Updates** → **Update all**.
- Или через терминал:

```sh
bb marketplace refresh rssitnt-plugins
bb plugin update --all
```

Все плагины используют только официальный `@get-bb/plugin-sdk` и не изменяют файлы самого BB.
