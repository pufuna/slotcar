# Геометрия лиц и кистей

В этой версии использованы фрагменты базовой сетки HM08 и деформации взрослых персонажей из [MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data). Исходная ревизия `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. Сами файлы сетки и деформаций опубликованы на условиях [CC0 1.0](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.ASSETS.md). См. также [пояснения проекта](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md) и [текст CC0](https://creativecommons.org/publicdomain/zero/1.0/).

В заголовках указаны Data Collection AB, Joel Palmius и Jonas Hauquier, 2020. Автор исходных деформаций — Manuel Bastioni. В игру включены преобразованные данные, без кода приложения MakeHuman, текстур и фотографий людей.

## Исходные данные

Пути относительно `makehuman/data` в указанной ревизии. Для сборки положите эти файлы в один каталог, сохранив их имена без каталогов.

- [3dobjs/base.obj](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj)
- Из [targets/macrodetails](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails) нужны `caucasian-male-young.target`, `caucasian-male-old.target`, `asian-male-young.target`, `african-male-young.target`, `caucasian-female-young.target` и `universal-male-young-averagemuscle-maxweight.target`.
- Из [targets/expression/units/caucasian](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/expression/units/caucasian) нужны `eye-left-closure.target`, `eye-right-closure.target`, `eyebrows-left-down.target`, `eyebrows-right-down.target` и `mouth-corner-puller.target`.

- Начиная с 0.144.0 понадобятся ещё [десять файлов для мимики](../expression-01440/ASSETS.md). Положите их в тот же каталог.

## Подготовка данных

[Скрипт подготовки](../../trainer/tools/bake_pilots.py) запускается отдельно от игры. Проверено с Python 3.12, NumPy 2.3.5, SciPy 1.17.0 и fast-simplification 0.2.0. Пример из корня проекта, где `sources` содержит перечисленные файлы.

```sh
python3 trainer/tools/bake_pilots.py sources baked
cmp baked/driver-head-data.js trainer/driver-head-data.js
cmp baked/driver-grip-data.js trainer/driver-grip-data.js
cmp baked/driver-face-data.js trainer/driver-face-data.js
```

Скрипт подгоняет голову по центрам глаз, переносит восемь наборов смещений на упрощённую сетку, рассчитывает локальное затенение и продолжает шею под воротник. Отдельно подгоняет каждую кисть под рукоять и курок, переносит границы ногтей, задаёт веса фаланг и строит упрощённый вариант кисти для общего плана.

Координаты хранятся с шагом 1/128 мм. Указанная точность относится к кодированию, анатомические размеры и позы подбирались для игровой сцены. Встроенные таблицы распаковываются при первом использовании. Для установки и игры скачивать эти материалы отдельно не нужно.
