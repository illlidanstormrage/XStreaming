import i18next from '../../i18n';

const {t} = i18next;

const others = [
  {
    name: 'native_touch',
    type: 'radio',
    requiresStreamRestart: true,
    title: t('Native touch'),
    description: t('Enable native touch input'),
    data: [
      {value: false, text: t('Disable')},
      {value: true, text: t('Enable')},
    ],
  },
  {
    name: 'show_session_report',
    type: 'radio',
    title: t('Session report'),
    description: t('Show session report after exiting game stream'),
    data: [
      {value: true, text: t('Enable')},
      {value: false, text: t('Disable')},
    ],
  },
];

export default others;
