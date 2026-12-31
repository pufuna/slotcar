# Данные мимики пилотов

Использованы деформации взрослого лица из проекта MakeHuman, ревизия `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. Исходные данные опубликованы на условиях [CC0 1.0](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.ASSETS.md). В заголовках указаны Manuel Bastioni, Data Collection AB, Joel Palmius и Jonas Hauquier.

Для воспроизведения сборки к [базовому набору и пяти исходным движениям](../pilots-01420/ASSETS.md) добавьте десять файлов из [каталога мимики](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/expression/units/caucasian). Сохраните исходные имена.

- `eye-left-slit.target`, `eye-right-slit.target`
- `eyebrows-left-up.target`, `eyebrows-right-up.target`
- `eyebrows-left-inner-up.target`, `eyebrows-right-inner-up.target`
- `nose-left-dilatation.target`, `nose-right-dilatation.target`
- `mouth-compression.target`, `mouth-depression.target`

[Скрипт подготовки](../../trainer/tools/bake_pilots.py) переносит смещения на общую сетку лица и вычисляет изменение нормалей при каждом движении. В `driver-face-data.js` записаны три набора движений и поправка освещения при моргании. Векторы смещений записаны с шагом 0,125 мм. Одна таблица обслуживает все лица, у каждого пилота свои коэффициенты смешивания. Данные входят в установщик и работают без подключения к сети.

[Форма волос и пряди](../../trainer/driver-hair.js), оттенки радужки, рисунок бровей и складки кожи рассчитываются в игре.
