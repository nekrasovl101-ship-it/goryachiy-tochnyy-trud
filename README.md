# Горячий Точный Труд

Игра в браузере на Three.js: покупаешь еду в магазинах и кормишь ею бомжей в «Кир кафе».

## Просто поиграть

В браузере: https://nekrasovl101-ship-it.github.io/goryachiy-tochnyy-trud/

Или скачай проект и открой `index.html` двойным щелчком. Всё внутри одного файла.

## Менять код в VS Code

1. В VS Code: **File → Open Folder** и выбери эту папку.
2. Нажми **F5**. Игра соберётся и откроется в Chrome.
3. Меняй код и сохраняй: страница обновится сама, а `index.html` пересоберётся.

Без VS Code: двойной щелчок по `Запустить.command` (Mac).

Нужен только [Node.js](https://nodejs.org). Библиотеки скачаются сами при первом запуске.

## Что где лежит

| Файл | Что внутри |
| --- | --- |
| `src/game.js` | правила: заказы, деньги, смены, прокачка |
| `src/products.js` | еда: названия, цены, вид |
| `src/rooms.js` | кафе и магазины внутри |
| `src/actor.js` | скелет, походка, позы, одежда |
| `src/people.js` | поведение прохожих и ходьба игрока |
| `src/cars.js`, `src/vehicle.js` | вид машин и езда |
| `src/city.js`, `src/textures.js` | город и текстуры |
| `src/main.js` | управление, камера, главный цикл |
| `src/characters.js` | реплики |

Проще всего начать с цен в `src/products.js` и реплик в `src/characters.js`.

## Чужая модель

Персонаж: «Gta-7-charchterobj», автор subrobishwes, [Sketchfab](https://sketchfab.com/3d-models/gta-7-charchterobj-62b19fe59565443baa3bb89078ac56db), лицензия [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Изменено: упрощена сетка, добавлен скелет, перекрашена одежда прохожих. Если выложишь игру, оставь эту подпись.
