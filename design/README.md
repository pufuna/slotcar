# Игровой интерфейс

В [версии 0.29.0](../trainer/README.md) используется красный вариант «Коралл». [Главное меню](../docs/coral-0290/home.jpg) · [Мотор](../docs/coral-0290/ps.jpg) · [Итоги](../docs/coral-0290/finish.jpg).

Ниже сохранены архивные эскизы для сравнения.

# Светлое оформление · три расцветки

[Сравнить главные меню](../docs/paddock-0281/preview.jpg) · [38 экранов в PDF](../docs/paddock-0281/Paddock-Light.pdf) · [Скачать интерактивный макет](https://github.com/pufuna/slotcar/releases/download/v0.28.1/Paddock-Light.html) · [Импорт светлых вариантов в Figma](https://github.com/pufuna/slotcar/releases/download/v0.28.1/Paddock-Figma.zip)

Режимы собраны слева. Под схемой Орска видны все восемь дорожек. Внизу экрана во время заезда крупнее показано текущее время, рядом — разница с лучшим кругом. Цвет полос дорожек сохраняется при смене оформления.

1. **Коралл**. Тёплая белая панель, красные кнопки, тёмный текст.
2. **Кобальт**. Холодная светлая панель с синими акцентами в цвет борта Орска.
3. **Мята**. Светлая зеленоватая панель, тёмно-зелёные кнопки.

Скачайте HTML и откройте его в браузере. Переключайтесь клавишами **1**, **2**, **3**. Для Figma используйте инструкцию ниже, выбрав архив **Paddock-Figma.zip** из выпуска 0.28.1.

# Slotcar Training · Три исходных варианта

[Все экраны в PDF](../docs/interface-0280/Slotcar-Interface.pdf) · [Три главных меню на одной картинке](../docs/interface-0280/Slotcar-Preview.jpg) · [Скачать архив для Figma](https://github.com/pufuna/slotcar/releases/download/v0.28.1/Slotcar-Figma.zip)

В каждом из трёх исходных вариантов 38 экранов. Для сравнения откройте [интерактивный просмотр](https://github.com/pufuna/slotcar/releases/download/v0.28.1/Slotcar-Interface.html) в браузере после скачивания. Интернет для просмотра не нужен.

* **1 · Рабочее место**. Режимы и дорожка слева, на столе подписаны точки взаимодействия. Во время заезда вся информация переходит в нижнюю строку.
* **2 · Стапель**. Светлая панель справа для настройки модели. В заезде время и дельту видно в левом верхнем углу.
* **3 · Эфир**. Крупные кнопки снизу и небольшая плавающая панель в заезде.

Клавиши **1**, **2**, **3** меняют оформление на том же экране. Кнопка **Все три** показывает его сразу в трёх вариантах. Выберите любой экран из списка или переходите стрелками. **Подсветить кнопки** показывает доступные переходы. Для полноэкранного просмотра нажмите **F**, для возврата — **Esc**. Например, откройте ящик с моделями, шасси, мотор и передачу или выберите тренировку и нажмите на паузу.

Это макеты с примерами значений и переходов. Запуск заезда, подключение к сети, регулировки и установка обновления показаны условно. Фотографии внутри макетов — кадры из симулятора. Реальные экраны версии 0.28.0 находятся в [отдельной папке](https://github.com/pufuna/slotcar/tree/v0.28.0/docs/desk-0280).

## Как открыть в Figma

1. Скачайте и распакуйте [Slotcar-Figma.zip](https://github.com/pufuna/slotcar/releases/download/v0.28.1/Slotcar-Figma.zip).
2. В настольной Figma откройте пустой файл Figma Design с правом редактирования. В меню **Plugins → Development → Import plugin from manifest…** выберите `manifest.json`. Файл `code.js` должен остаться рядом.
3. В **Plugins → Development** запустите **Slotcar Training · Три интерфейса** один раз. Дождитесь появления трёх выделенных главных экранов. Сохраните файл в своём проекте.

Получится 114 фреймов размером 1440 × 900. Слева направо идут три оформления, вниз — экраны в одном порядке. Интерфейс собран из текста Inter, векторов и прямоугольников, объекты 3D-сцены остаются единым фоновым изображением. Текст в HTML набран Manrope. В Figma ширина надписей может немного отличаться. Плагин добавляет прототипные переходы, если редактор поддерживает их запись. У плагина нет сетевого доступа.

## Сравнение без скачивания

### Светлое оформление

Нажмите на картинку, чтобы увеличить её.

| 1 · Коралл | 2 · Кобальт | 3 · Мята |
|:---:|:---:|:---:|
| [![Главное меню](../docs/paddock-0281/home-1.jpg)](../docs/paddock-0281/home-1.jpg) | [![Главное меню](../docs/paddock-0281/home-2.jpg)](../docs/paddock-0281/home-2.jpg) | [![Главное меню](../docs/paddock-0281/home-3.jpg)](../docs/paddock-0281/home-3.jpg) |
| [![Ящик](../docs/paddock-0281/drawer-1.jpg)](../docs/paddock-0281/drawer-1.jpg) | [![Ящик](../docs/paddock-0281/drawer-2.jpg)](../docs/paddock-0281/drawer-2.jpg) | [![Ящик](../docs/paddock-0281/drawer-3.jpg)](../docs/paddock-0281/drawer-3.jpg) |
| [![Пара](../docs/paddock-0281/gear-1.jpg)](../docs/paddock-0281/gear-1.jpg) | [![Пара](../docs/paddock-0281/gear-2.jpg)](../docs/paddock-0281/gear-2.jpg) | [![Пара](../docs/paddock-0281/gear-3.jpg)](../docs/paddock-0281/gear-3.jpg) |
| [![Покраска](../docs/paddock-0281/colour-1.jpg)](../docs/paddock-0281/colour-1.jpg) | [![Покраска](../docs/paddock-0281/colour-2.jpg)](../docs/paddock-0281/colour-2.jpg) | [![Покраска](../docs/paddock-0281/colour-3.jpg)](../docs/paddock-0281/colour-3.jpg) |
| [![Заезд](../docs/paddock-0281/race-1.jpg)](../docs/paddock-0281/race-1.jpg) | [![Заезд](../docs/paddock-0281/race-2.jpg)](../docs/paddock-0281/race-2.jpg) | [![Заезд](../docs/paddock-0281/race-3.jpg)](../docs/paddock-0281/race-3.jpg) |
| [![Пауза](../docs/paddock-0281/pause-1.jpg)](../docs/paddock-0281/pause-1.jpg) | [![Пауза](../docs/paddock-0281/pause-2.jpg)](../docs/paddock-0281/pause-2.jpg) | [![Пауза](../docs/paddock-0281/pause-3.jpg)](../docs/paddock-0281/pause-3.jpg) |
| [![Квалификация](../docs/paddock-0281/qual-1.jpg)](../docs/paddock-0281/qual-1.jpg) | [![Квалификация](../docs/paddock-0281/qual-2.jpg)](../docs/paddock-0281/qual-2.jpg) | [![Квалификация](../docs/paddock-0281/qual-3.jpg)](../docs/paddock-0281/qual-3.jpg) |
| [![Протокол](../docs/paddock-0281/result-1.jpg)](../docs/paddock-0281/result-1.jpg) | [![Протокол](../docs/paddock-0281/result-2.jpg)](../docs/paddock-0281/result-2.jpg) | [![Протокол](../docs/paddock-0281/result-3.jpg)](../docs/paddock-0281/result-3.jpg) |
| [![Графика](../docs/paddock-0281/settings-1.jpg)](../docs/paddock-0281/settings-1.jpg) | [![Графика](../docs/paddock-0281/settings-2.jpg)](../docs/paddock-0281/settings-2.jpg) | [![Графика](../docs/paddock-0281/settings-3.jpg)](../docs/paddock-0281/settings-3.jpg) |
| [![Пульт](../docs/paddock-0281/pad-1.jpg)](../docs/paddock-0281/pad-1.jpg) | [![Пульт](../docs/paddock-0281/pad-2.jpg)](../docs/paddock-0281/pad-2.jpg) | [![Пульт](../docs/paddock-0281/pad-3.jpg)](../docs/paddock-0281/pad-3.jpg) |
| [![Кнопки](../docs/paddock-0281/parts-1.jpg)](../docs/paddock-0281/parts-1.jpg) | [![Кнопки](../docs/paddock-0281/parts-2.jpg)](../docs/paddock-0281/parts-2.jpg) | [![Кнопки](../docs/paddock-0281/parts-3.jpg)](../docs/paddock-0281/parts-3.jpg) |

### Исходные варианты

| 1 · Рабочее место | 2 · Стапель | 3 · Эфир |
|:---:|:---:|:---:|
| [![Главное меню](../docs/interface-0280/home-1.jpg)](../docs/interface-0280/home-1.jpg) | [![Главное меню](../docs/interface-0280/home-2.jpg)](../docs/interface-0280/home-2.jpg) | [![Главное меню](../docs/interface-0280/home-3.jpg)](../docs/interface-0280/home-3.jpg) |
| [![Ящик](../docs/interface-0280/drawer-1.jpg)](../docs/interface-0280/drawer-1.jpg) | [![Ящик](../docs/interface-0280/drawer-2.jpg)](../docs/interface-0280/drawer-2.jpg) | [![Ящик](../docs/interface-0280/drawer-3.jpg)](../docs/interface-0280/drawer-3.jpg) |
| [![Пара](../docs/interface-0280/gear-1.jpg)](../docs/interface-0280/gear-1.jpg) | [![Пара](../docs/interface-0280/gear-2.jpg)](../docs/interface-0280/gear-2.jpg) | [![Пара](../docs/interface-0280/gear-3.jpg)](../docs/interface-0280/gear-3.jpg) |
| [![Покраска](../docs/interface-0280/colour-1.jpg)](../docs/interface-0280/colour-1.jpg) | [![Покраска](../docs/interface-0280/colour-2.jpg)](../docs/interface-0280/colour-2.jpg) | [![Покраска](../docs/interface-0280/colour-3.jpg)](../docs/interface-0280/colour-3.jpg) |
| [![Заезд](../docs/interface-0280/race-1.jpg)](../docs/interface-0280/race-1.jpg) | [![Заезд](../docs/interface-0280/race-2.jpg)](../docs/interface-0280/race-2.jpg) | [![Заезд](../docs/interface-0280/race-3.jpg)](../docs/interface-0280/race-3.jpg) |
| [![Пауза](../docs/interface-0280/pause-1.jpg)](../docs/interface-0280/pause-1.jpg) | [![Пауза](../docs/interface-0280/pause-2.jpg)](../docs/interface-0280/pause-2.jpg) | [![Пауза](../docs/interface-0280/pause-3.jpg)](../docs/interface-0280/pause-3.jpg) |
| [![Квалификация](../docs/interface-0280/qual-1.jpg)](../docs/interface-0280/qual-1.jpg) | [![Квалификация](../docs/interface-0280/qual-2.jpg)](../docs/interface-0280/qual-2.jpg) | [![Квалификация](../docs/interface-0280/qual-3.jpg)](../docs/interface-0280/qual-3.jpg) |
| [![Протокол](../docs/interface-0280/result-1.jpg)](../docs/interface-0280/result-1.jpg) | [![Протокол](../docs/interface-0280/result-2.jpg)](../docs/interface-0280/result-2.jpg) | [![Протокол](../docs/interface-0280/result-3.jpg)](../docs/interface-0280/result-3.jpg) |
| [![Графика](../docs/interface-0280/settings-1.jpg)](../docs/interface-0280/settings-1.jpg) | [![Графика](../docs/interface-0280/settings-2.jpg)](../docs/interface-0280/settings-2.jpg) | [![Графика](../docs/interface-0280/settings-3.jpg)](../docs/interface-0280/settings-3.jpg) |
| [![Пульт](../docs/interface-0280/pad-1.jpg)](../docs/interface-0280/pad-1.jpg) | [![Пульт](../docs/interface-0280/pad-2.jpg)](../docs/interface-0280/pad-2.jpg) | [![Пульт](../docs/interface-0280/pad-3.jpg)](../docs/interface-0280/pad-3.jpg) |
| [![Кнопки](../docs/interface-0280/parts-1.jpg)](../docs/interface-0280/parts-1.jpg) | [![Кнопки](../docs/interface-0280/parts-2.jpg)](../docs/interface-0280/parts-2.jpg) | [![Кнопки](../docs/interface-0280/parts-3.jpg)](../docs/interface-0280/parts-3.jpg) |

## Сборка из репозитория

Из каталога `design` выполните `node concepts.mjs /tmp/slotcar-design`. Для светлого варианта используйте отдельную папку и ключ `node concepts.mjs /tmp/slotcar-light --paddock`. В полученной папке откройте `Paddock-Light.html` или `Slotcar-Interface.html`. В ZIP для Figma входят `manifest.json`, `code.js` и этот файл. Для сборки нужны фоновые изображения из `docs/interface-0280` и шрифты из `trainer/fonts`.
