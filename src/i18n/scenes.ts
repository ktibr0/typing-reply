/** Labels for scene operations in the editor and player. */
export const SCENE_LABELS = {
  ru: {
    scene: 'Сцена', charge: 'Зарядка', battery: 'Разрядка', wet: 'Капля и протирка',
    update: 'Перезагрузка', compress: 'Бутафорский ИИ', listen: 'Прослушивание', record: 'Запись тишины',
    terminal: 'Разрядка, перезагрузка и запись тишины завершают сценарий.',
    autoplay: 'Браузер выключил звук. Нажми, чтобы включить',
  },
  en: {
    scene: 'Scene', charge: 'Charging', battery: 'Battery drain', wet: 'Drop and wipe',
    update: 'Restart', compress: 'Pretend AI', listen: 'Listening', record: 'Recording silence',
    terminal: 'Battery drain, restart and recording silence end the scenario.',
    autoplay: 'The browser muted the sound. Tap to enable it',
  },
  es: {
    scene: 'Escena', charge: 'Carga', battery: 'Batería agotada', wet: 'Gota y limpieza',
    update: 'Reinicio', compress: 'IA de utilería', listen: 'Escucha', record: 'Grabación de silencio',
    terminal: 'La batería agotada, el reinicio y la grabación de silencio terminan el escenario.',
    autoplay: 'El navegador silenció el sonido. Toca para activarlo',
  },
  fr: {
    scene: 'Scène', charge: 'Charge', battery: 'Batterie vide', wet: 'Goutte et nettoyage',
    update: 'Redémarrage', compress: 'IA de théâtre', listen: 'Écoute', record: 'Enregistrement du silence',
    terminal: 'La batterie vide, le redémarrage et l’enregistrement du silence terminent le scénario.',
    autoplay: 'Le navigateur a coupé le son. Appuie pour l’activer',
  },
} as const;
