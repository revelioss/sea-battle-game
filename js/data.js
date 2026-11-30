/* Captains, levels, story — all UI copy in Russian */
(function (global) {
  const LETTERS = "АБВГДЕЖЗИКЛМНОПРСТ";

  const CAPTAINS = {
    elya: {
      id: "elya",
      name: "Еля",
      fullName: "Капитан Еля",
      portrait: "assets/portrait_elya.jpg",
      color: "#2e8b57",
      ability: "radar",
      abilityName: "Радар",
      abilityHint: "Открывает клетки 3×3, не стреляя",
      cooldown: 4,
      blurb: "Любит карты, очки и точный расчёт. Его радар подсвечивает море вокруг выбранной клетки."
    },
    dev: {
      id: "dev",
      name: "Дэв",
      fullName: "Капитан Дэв",
      portrait: "assets/portrait_dev.jpg",
      color: "#1e4e8c",
      ability: "torpedo",
      abilityName: "Торпеда",
      abilityHint: "Три клетки в линию за один залп",
      cooldown: 4,
      blurb: "Смелый и надёжный. Его торпеда проходит сразу через три клетки подряд."
    },
    tim: {
      id: "tim",
      name: "Тим",
      fullName: "Капитан Тим",
      portrait: "assets/portrait_tim.jpg",
      color: "#c43c3c",
      ability: "double",
      abilityName: "Двойной залп",
      abilityHint: "Два выстрела за один ход",
      cooldown: 3,
      blurb: "Самый юный капитан. Компас всегда с ним, а залп у него двойной."
    },
    kisulya: {
      id: "kisulya",
      name: "Кисуля",
      fullName: "Капитан Кисуля",
      portrait: "assets/portrait_kisulya.jpg",
      color: "#d97706",
      ability: "scout",
      abilityName: "Кошачья разведка",
      abilityHint: "Мурзик находит одну клетку корабля",
      cooldown: 5,
      blurb: "Весёлый друг и хозяин кота Мурзика. Вместе они выслеживают скрытый корабль."
    }
  };

  const PORTRAITS = {
    elya: "assets/portrait_elya.jpg",
    dev: "assets/portrait_dev.jpg",
    tim: "assets/portrait_tim.jpg",
    kisulya: "assets/portrait_kisulya.jpg",
    kraken: "assets/portrait_kraken.jpg"
  };

  function shipName(len, kind) {
    if (kind === "kraken") return "Кракен";
    if (len >= 5) return "Флагман";
    if (len === 4) return "Линкор";
    if (len === 3) return "Крейсер";
    if (len === 2) return "Эсминец";
    return "Катер";
  }

  const LEVELS = [
    {
      id: 1,
      name: "Тихая гавань",
      subtitle: "Учебный бой",
      bg: "assets/bg_harbor.jpg",
      size: 8,
      fleet: [4, 3, 2, 2],
      ai: "easy",
      islands: 0,
      mines: 0,
      fog: false,
      boss: false,
      intro: [
        { who: "elya", text: "Тихая гавань. Здесь учебный бой — самый простой флот и ясная вода." },
        { who: "tim", text: "Я уже выбрал место для линкора. Вперёд, капитаны!" }
      ],
      victory: [
        { who: "dev", text: "Есть! Первый пиратский флот на дне. Дальше будет сложнее." }
      ]
    },
    {
      id: 2,
      name: "Туманный пролив",
      subtitle: "Густой туман",
      bg: "assets/bg_fog.jpg",
      size: 9,
      fleet: [4, 3, 3, 2, 2],
      ai: "medium",
      islands: 0,
      mines: 0,
      fog: true,
      boss: false,
      intro: [
        { who: "tim", text: "Какой густой туман… почти ничего не видно." },
        { who: "kisulya", text: "Мурзик, помоги нам найти корабли! А Еля, доставай радар." }
      ],
      victory: [
        { who: "elya", text: "Туман рассеялся. Отличная работа! Держим курс дальше." }
      ]
    },
    {
      id: 3,
      name: "Островной риф",
      subtitle: "Скалы и острова",
      bg: "assets/bg_reef.jpg",
      size: 10,
      fleet: [4, 3, 3, 2, 2, 1],
      ai: "medium",
      islands: 6,
      mines: 0,
      fog: false,
      boss: false,
      intro: [
        { who: "dev", text: "Острова и рифы. Сюда корабль не поставить — и стрелять по скалам бесполезно." },
        { who: "elya", text: "Обходите камни и ставьте флот в свободной воде." }
      ],
      victory: [
        { who: "tim", text: "Мы обошли все рифы! Я же говорил: компас не подведёт." }
      ]
    },
    {
      id: 4,
      name: "Минные воды",
      subtitle: "Осторожно, мины!",
      bg: "assets/bg_mines.jpg",
      size: 10,
      fleet: [4, 3, 3, 2, 2, 1, 1],
      ai: "hard",
      islands: 3,
      mines: 4,
      fog: false,
      boss: false,
      intro: [
        { who: "kisulya", text: "Осторожно, мины! Если попасть — бабах на всю округу." },
        { who: "elya", text: "Зато взрыв может открыть сразу несколько клеток. Главное — не наши." }
      ],
      victory: [
        { who: "dev", text: "Минные воды позади. Впереди сам Капитан Кракен…" }
      ]
    },
    {
      id: 5,
      name: "Капитан Кракен",
      subtitle: "Финальный бой",
      bg: "assets/bg_boss.jpg",
      size: 10,
      fleet: [4, 3, 3, 2, 2, 1],
      krakenLen: 5,
      ai: "hard",
      islands: 2,
      mines: 2,
      fog: false,
      boss: true,
      krakenHp: 10,
      intro: [
        { who: "kraken", text: "Хо-хо! А вы крепкие. Тогда держите щупальца, чернила и мой самый большой флот!" },
        { who: "tim", text: "Держитесь вместе. Мы почти дома." },
        { who: "dev", text: "Бейте по щупальцам Кракена — так мы снимем его силу!" }
      ],
      victory: [
        { who: "kraken", text: "Вот это бой! Честно победили. Возвращайтесь домой, капитаны. И заходите ещё… поиграть." },
        { who: "elya", text: "Спасибо, капитан. Ты вовсе не страшный." },
        { who: "kisulya", text: "Мурзик, мы победили!" },
        { who: "tim", text: "Лучшая игра в морской бой на свете." }
      ],
      phase2: { who: "kraken", text: "Ещё не вечер! Мои корабли умеют чиниться, а море — темнеть!" }
    }
  ];

  const INTRO = [
    { img: "assets/story_intro1.jpg", who: "elya", text: "Ну что, капитаны? Сегодня я выиграю в морской бой!" },
    { img: "assets/story_intro1.jpg", who: "dev", text: "Мечтай! Мой флот ещё ни разу не тонул." },
    { img: "assets/story_intro1.jpg", who: "kisulya", text: "А мой кот уже всё разведал. Правда, Мурзик?" },
    { img: "assets/story_intro2.jpg", who: "tim", text: "Ребята… поле светится!" },
    { img: "assets/story_intro2.jpg", who: "elya", text: "Держитесь! Нас затягивает в игру!" },
    { img: "assets/story_intro3.jpg", who: "dev", text: "Мы… на настоящей яхте?!" },
    { img: "assets/story_intro3.jpg", who: "kisulya", text: "И вон тот фиолетовый пират машет щупальцами!" },
    { img: "assets/story_intro3.jpg", who: "kraken", text: "Хо-хо! Я — Капитан Кракен! Победите мой флот — и я верну вас домой." },
    { img: "assets/story_intro3.jpg", who: "kraken", text: "Проиграете — останетесь в море до следующей партии. Хо-хо!" },
    { img: "assets/story_intro3.jpg", who: "tim", text: "Мы не боимся. Четыре капитана справятся!" }
  ];

  const FINALE = [
    { img: "assets/story_finale.jpg", who: "kraken", text: "Белый флаг! Вы настоящие капитаны. Спасибо за честный бой." },
    { img: "assets/story_finale.jpg", who: "elya", text: "А теперь — домой. Но в эту игру мы ещё обязательно сыграем." },
    { img: "assets/story_finale.jpg", who: "dev", text: "Только в следующий раз я буду главным капитаном." },
    { img: "assets/story_finale.jpg", who: "kisulya", text: "Мурзик тоже хочет медаль!" },
    { img: "assets/story_finale.jpg", who: "tim", text: "Курс на дом. Компас показывает — мы уже почти там." }
  ];

  const HELP = [
    "Выберите капитана — у каждого своё особое умение с перезарядкой.",
    "Расставьте корабли вручную или нажмите «Авто». Поворот — кнопка или клавиша R.",
    "Корабли нельзя ставить вплотную друг к другу, даже по диагонали.",
    "Стреляйте по полю врага. Промах — всплеск, попадание — вспышка, потопленный корабль открывает воду вокруг.",
    "Острова — это скалы: на них нельзя ставить корабли и незачем стрелять.",
    "Мины взрываются крестом и задевают соседние клетки. Осторожно!",
    "В тумане клетки скрыты, пока вы не выстрелите рядом или не включите умение.",
    "Капитан Кракен бьёт щупальцами, пускает чернила и чинит корабли. Попадания по клеткам Кракена снимают его здоровье.",
    "Прогресс сохраняется на этом устройстве. Удачи, капитаны!"
  ];

  const SAVE_KEY = "fourCaptainsSeaBattle_v1";

  global.GAME_DATA = {
    LETTERS,
    CAPTAINS,
    PORTRAITS,
    LEVELS,
    INTRO,
    FINALE,
    HELP,
    SAVE_KEY,
    shipName,
    TITLE: "Морской бой",
    SUBTITLE: "Четыре капитана"
  };
})(window);
