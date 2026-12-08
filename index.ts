import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import App from './App';
import { widgetTaskHandler } from './src/widget/widgetTask';
// Tâche GPS d'arrière-plan : doit être définie dès le chargement du bundle.
import './src/run/tracker';

registerRootComponent(App);
registerWidgetTaskHandler(widgetTaskHandler);
