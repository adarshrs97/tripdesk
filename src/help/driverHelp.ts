/**
 * Help for the driver phone app, in English and Malayalam.
 * Shown inside the driver app (the ? button) and included in the Help & About document.
 */
export interface DriverHelpSection {
  title: string;
  points: string[];
}

export const DRIVER_HELP: Record<'en' | 'ml', { intro: string; sections: DriverHelpSection[] }> = {
  en: {
    intro: 'This app is only for your duties. What you save here goes straight to the office trip ledger, and the office bills the customer from it.',
    sections: [
      {
        title: 'Signing in',
        points: [
          'Sign in with the email the office gave you. You will only ever see this driver app.',
          'If it says your sign-in is not linked to a driver, call the office: they link it in Settings → Users.',
          'Add the app to your home screen from the browser menu (“Add to Home screen”) so it opens like an app.',
        ],
      },
      {
        title: 'Every duty',
        points: [
          'Check the vehicle number and customer at the top. If they are wrong, call the office before starting.',
          'Start: enter the odometer reading shown on the meter (it is filled in from your last duty — correct it if needed), then press START.',
          'The app remembers a started duty even if you close it or the phone restarts.',
          'End: enter the closing odometer, tick night or outstation bata if it applies, add tolls or parking paid, and press FINISH.',
          'Take a photo of the odometer when you can. It helps the office if the customer questions the kilometres.',
          'A duty that ends after midnight is saved on the day it started.',
        ],
      },
      {
        title: 'Bookings from the office',
        points: [
          'Trips the office has given you for the next few days are listed under “My bookings”, with pickup time, place and customer phone.',
          'Tap the phone number to call the customer. Changes to a booking are made by the office; call them if something is wrong.',
          'At pickup press “Start this trip” and enter the odometer. At drop press “Finish this trip”, enter the closing odometer, any toll or parking, and a note. The office sees the km and hours on the booking and bills from them.',
          'Booking trips are recorded on the booking, not on the monthly contract duty above.',
        ],
      },
      {
        title: 'Fuel',
        points: [
          'After filling fuel, press “Log fuel”, enter the odometer, litres and rate, and take a photo of the receipt.',
          'The office checks each entry against the vehicle’s mileage before paying it back.',
        ],
      },
      {
        title: 'No network?',
        points: [
          'You can still finish a duty. It is kept on the phone and an orange bar shows how many are waiting.',
          'They are sent by themselves when the network returns, or press “Sync” on the orange bar.',
          'Do not clear the browser data or uninstall the app while trips are waiting.',
        ],
      },
      {
        title: 'Mistakes',
        points: [
          'Once saved you cannot edit a duty from the phone. Call the office and they will correct it in the ledger.',
          'After the month is billed, the office locks it and nobody can change those days.',
        ],
      },
    ],
  },
  ml: {
    intro: 'ഈ ആപ്പ് നിങ്ങളുടെ ഡ്യൂട്ടികൾക്ക് മാത്രം. ഇവിടെ സേവ് ചെയ്യുന്നത് നേരെ ഓഫീസ് ലഡ്ജറിലേക്ക് പോകും; അതിൽ നിന്നാണ് കസ്റ്റമർക്ക് ബിൽ ചെയ്യുന്നത്.',
    sections: [
      {
        title: 'സൈൻ ഇൻ',
        points: [
          'ഓഫീസ് തന്ന ഇമെയിൽ ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുക. നിങ്ങൾക്ക് ഈ ഡ്രൈവർ ആപ്പ് മാത്രമേ കാണൂ.',
          '“ഡ്രൈവറുമായി ബന്ധിപ്പിച്ചിട്ടില്ല” എന്ന് കണ്ടാൽ ഓഫീസിൽ വിളിക്കുക.',
          'ബ്രൗസർ മെനുവിൽ “Add to Home screen” അമർത്തി ആപ്പ് ഹോം സ്ക്രീനിൽ ചേർക്കാം.',
        ],
      },
      {
        title: 'ഓരോ ഡ്യൂട്ടിയും',
        points: [
          'മുകളിലെ വാഹന നമ്പറും കസ്റ്റമറും ശരിയാണോ എന്ന് നോക്കുക. തെറ്റാണെങ്കിൽ ഓഫീസിൽ വിളിക്കുക.',
          'തുടക്കം: മീറ്ററിലെ കി.മീ. നൽകി (കഴിഞ്ഞ ഡ്യൂട്ടിയിൽ നിന്ന് നിറച്ചിരിക്കും — ആവശ്യമെങ്കിൽ തിരുത്തുക) “ആരംഭിക്കുക” അമർത്തുക.',
          'ആപ്പ് അടച്ചാലും ഫോൺ റീസ്റ്റാർട്ട് ആയാലും തുടങ്ങിയ ഡ്യൂട്ടി ഓർമ്മയിലുണ്ടാകും.',
          'അവസാനം: അവസാന കി.മീ. നൽകി, നൈറ്റ്/ഔട്ട്സ്റ്റേഷൻ ബാറ്റ ടിക്ക് ചെയ്ത്, ടോൾ/പാർക്കിംഗ് ചേർത്ത് “അവസാനിപ്പിക്കുക” അമർത്തുക.',
          'കഴിയുമെങ്കിൽ മീറ്ററിന്റെ ഫോട്ടോ എടുക്കുക.',
          'അർദ്ധരാത്രി കഴിഞ്ഞ് തീരുന്ന ഡ്യൂട്ടി തുടങ്ങിയ ദിവസത്തിൽ രേഖപ്പെടുത്തും.',
        ],
      },
      {
        title: 'ഓഫീസിൽ നിന്നുള്ള ബുക്കിംഗുകൾ',
        points: [
          'അടുത്ത ദിവസങ്ങളിലെ നിങ്ങളുടെ യാത്രകൾ “എന്റെ ബുക്കിംഗുകൾ” എന്നതിൽ കാണാം.',
          'നമ്പറിൽ തൊട്ടാൽ കസ്റ്റമറെ വിളിക്കാം. മാറ്റങ്ങൾ ഓഫീസ് ചെയ്യും.',
          'പിക്കപ്പിൽ “ഈ യാത്ര ആരംഭിക്കുക” അമർത്തി കി.മീ. നൽകുക. ഡ്രോപ്പിൽ “ഈ യാത്ര അവസാനിപ്പിക്കുക” അമർത്തി അവസാന കി.മീ., ടോൾ/പാർക്കിംഗ് നൽകുക.',
        ],
      },
      {
        title: 'ഇന്ധനം',
        points: ['ഇന്ധനം നിറച്ച ശേഷം “ഇന്ധനം രേഖപ്പെടുത്തുക” അമർത്തി കി.മീ., ലിറ്റർ, നിരക്ക് നൽകി രസീതിന്റെ ഫോട്ടോ എടുക്കുക.'],
      },
      {
        title: 'നെറ്റ് ഇല്ലെങ്കിൽ',
        points: [
          'ഡ്യൂട്ടി അവസാനിപ്പിക്കാം; അത് ഫോണിൽ സൂക്ഷിക്കും. നെറ്റ് വരുമ്പോൾ തനിയെ അയയ്ക്കും, അല്ലെങ്കിൽ “സിങ്ക്” അമർത്തുക.',
          'യാത്രകൾ കാത്തിരിക്കുമ്പോൾ ബ്രൗസർ ഡാറ്റ മായ്ക്കരുത്.',
        ],
      },
      {
        title: 'തെറ്റുകൾ',
        points: ['സേവ് ചെയ്ത ഡ്യൂട്ടി ഫോണിൽ നിന്ന് തിരുത്താനാവില്ല. ഓഫീസിൽ വിളിക്കുക; അവർ ലഡ്ജറിൽ തിരുത്തും.'],
      },
    ],
  },
};

/** How the driver app connects to the office screens (for the Help & About document). */
export const DRIVER_RELATIONS: string[] = [
  'Settings → Users: an administrator creates the driver’s sign-in and links it to the driver record. Drivers only ever see the driver app.',
  'Fleet → Drivers: the driver’s assigned vehicle decides which vehicle the app shows.',
  'Daily Trip Ledger: each finished duty becomes that day’s row for the vehicle’s current contract. The office reviews and corrects it there.',
  'Trip Planning / Bookings: bookings allocated to the driver appear in the app for the next few days (without amounts). The driver starts and finishes them there; the readings fill the booking’s duty slip, show in Bookings, and toll/parking and km go onto the booking’s invoice.',
  'Fuel & Expenses: fuel logged in the app goes to the office review queue with its receipt photo.',
  'Month close: once a month is invoiced the ledger days are locked and the driver can no longer change them.',
];
