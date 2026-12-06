// File generated for Osiyo Catering Firebase Integration
import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static const String databaseId = 'ai-studio-34bb5cd3-b215-44b9-b576-9411cedc5972';

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        return android;
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyAtYN9N_vYeK2qFIo9TCBfXgKix1r7P6yI',
    appId: '1:223437440639:web:61c8c8bf9685fbfad1214a',
    messagingSenderId: '223437440639',
    projectId: 'foodmanager-137a6',
    authDomain: 'foodmanager-137a6.firebaseapp.com',
    storageBucket: 'foodmanager-137a6.firebasestorage.app',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyAtYN9N_vYeK2qFIo9TCBfXgKix1r7P6yI',
    appId: '1:223437440639:android:61c8c8bf9685fbfad1214a',
    messagingSenderId: '223437440639',
    projectId: 'foodmanager-137a6',
    storageBucket: 'foodmanager-137a6.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'AIzaSyAtYN9N_vYeK2qFIo9TCBfXgKix1r7P6yI',
    appId: '1:223437440639:ios:61c8c8bf9685fbfad1214a',
    messagingSenderId: '223437440639',
    projectId: 'foodmanager-137a6',
    storageBucket: 'foodmanager-137a6.firebasestorage.app',
    iosBundleId: 'uz.osiyo.catering',
  );
}
