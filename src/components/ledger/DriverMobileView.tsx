import React, { useState, useEffect, useRef } from 'react';
import {
  Car,
  Clock,
  Gauge,
  CheckCircle2,
  Moon,
  MapPin,
  Receipt,
  Wifi,
  WifiOff,
  ArrowLeft,
  Camera,
  Languages,
  RefreshCw,
  Trash2,
  Fuel,
  HelpCircle,
  LogOut,
  CalendarClock,
  Phone,
  AlertTriangle,
} from 'lucide-react';
import { DriverAppService, DriverHome, localIsoDate, dutyMinutes, formatDuration } from '../../services/driverAppService';
import { DriverFuelLogModal } from '../expenses/DriverFuelLogModal';
import { DriverHelpSheet } from '../help/DriverHelpSheet';
import { offlineQueue, QueuedTrip } from '../../services/offlineQueue';
import { ledgerService } from '../../services/ledgerService';
import { DayLedgerEntry } from '../../engine';
import { useAuth } from '../../context/AuthContext';
import { MastersService, Driver, Vehicle, Contract, Customer } from '../../services/mastersService';

interface DriverMobileViewProps {
  /** Only for office users previewing the driver app; drivers have no way back to the office screens. */
  onBackToOffice?: () => void;
}

export const DriverMobileView: React.FC<DriverMobileViewProps> = ({ onBackToOffice }) => {
  // Language toggle: English ('en') vs Malayalam ('ml')
  const [lang, setLang] = useState<'en' | 'ml'>('en');

  // Who is driving what today (was a fixed driver / vehicle / contract and the date 31 Aug 2026)
  const { currentUser, logout } = useAuth();
  const isDriver = currentUser?.role === 'driver';
  const [me, setMe] = useState<{ driver?: Driver; vehicle?: Vehicle; contract?: Contract; customer?: Customer }>({});
  const [home, setHome] = useState<DriverHome>({ bookings: [] });
  const [homeError, setHomeError] = useState<string | null>(null);
  const [showFuel, setShowFuel] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  // Booking trip being started or finished from "My bookings"
  const [tripForm, setTripForm] = useState<{ id: string; action: 'start' | 'finish'; km: string; toll: string; parking: string; notes: string } | null>(null);
  const [tripBusy, setTripBusy] = useState(false);
  const reloadHome = () =>
    DriverAppService.getHome()
      .then((h) => {
        setHome(h);
        setHomeError(null);
      })
      .catch((e) => setHomeError(e.message));
  const todayIso = localIsoDate();
  useEffect(() => {
    if (isDriver) {
      // Drivers cannot read the customer or contract lists; the office link comes from one safe lookup
      DriverAppService.getHome()
        .then((h) => {
          setHome(h);
          setHomeError(null);
        })
        .catch((e) => setHomeError(e.message));
      MastersService.getVehicles().catch(() => undefined); // fills the plate lookup used when saving
      return;
    }
    // Office preview: show the app for the first driver with a vehicle
    Promise.all([MastersService.getDrivers(), MastersService.getVehicles(), MastersService.getContracts(), MastersService.getCustomers()]).then(
      ([drivers, vehicles, contracts, customers]) => {
        const driver = drivers.find((d) => d.assignedVehicleId || d.currentVehicleId) || drivers[0];
        const vehicle = vehicles.find((v) => v.id === (driver?.assignedVehicleId || driver?.currentVehicleId));
        const live = contracts.filter((c) => c.status !== 'terminated');
        const contract = live.find((c) => c.billingStyle === 'format_a' || c.pricingModel === 'monthly_fixed') || live[0];
        setMe({ driver, vehicle, contract, customer: customers.find((c) => c.id === contract?.customerId) });
      }
    );
  }, [isDriver]);
  const driverInfo = isDriver ? home.driver : me.driver ? { id: me.driver.id, name: me.driver.name } : undefined;
  const vehicleInfo = isDriver
    ? home.vehicle
    : me.vehicle
    ? { id: me.vehicle.id, regNo: me.vehicle.regNo, displayRegNo: me.vehicle.displayRegNo, makeModel: me.vehicle.makeModel }
    : null;
  const contractInfo = isDriver
    ? home.contract
    : me.contract
    ? { id: me.contract.id, agreementNo: me.contract.agreementNo, customerName: me.customer?.name }
    : null;
  const contractId = contractInfo?.id || '';

  // Shift state: 'idle' (ready to start), 'on_trip' (trip active), 'completed' (trip finished)
  const [shiftState, setShiftState] = useState<'idle' | 'on_trip' | 'completed'>('idle');

  // Network & Queue state
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [queuedTrips, setQueuedTrips] = useState<QueuedTrip[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Form states
  const [startKm, setStartKm] = useState('');
  const [startTime, setStartTime] = useState('');
  const [closeKm, setCloseKm] = useState('');
  const [closeTime, setCloseTime] = useState('');
  const [nightBata, setNightBata] = useState(false);
  const [outstationBata, setOutstationBata] = useState(false);
  const [tollAmount, setTollAmount] = useState('');
  const [routeNotes, setRouteNotes] = useState('');

  // Camera & Image Compression State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);

  // Toast notification
  const [toast, setToast] = useState<string | null>(null);

  // Refresh queued trips from IndexedDB
  const refreshQueue = async () => {
    try {
      const items = await offlineQueue.getAll();
      setQueuedTrips(items);
    } catch {
      setQueuedTrips([]);
    }
  };

  useEffect(() => {
    refreshQueue();

    const handleOnline = () => {
      setIsOffline(false);
      handleSyncNow();
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const t = {
    en: {
      appName: 'Starciti Driver Desk',
      driverName: driverInfo?.name || currentUser?.name || 'Driver',
      vehicle: vehicleInfo ? `${vehicleInfo.displayRegNo || vehicleInfo.regNo}${vehicleInfo.makeModel ? ` (${vehicleInfo.makeModel})` : ''}` : 'No vehicle assigned — ask the office',
      contract: contractInfo?.customerName || contractInfo?.agreementNo || 'No contract duty yet',
      today: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      statusIdle: 'Off Duty • Ready to Start',
      statusActive: 'Shift Active • Driving',
      statusFinished: 'Shift Completed & Synced',
      startTripBtn: 'START TRIP / SHIFT',
      finishTripBtn: 'FINISH TRIP / SHIFT',
      startKmLabel: 'Starting Odometer (KM)',
      closeKmLabel: 'Closing Odometer (KM)',
      startTimeLabel: 'Start Time',
      closeTimeLabel: 'Close Time',
      nightBataLabel: 'Night Bata (₹200)',
      nightBataSub: 'Auto-suggested for duty before 6:00 AM or after 10:00 PM',
      outstationLabel: 'Outstation Halt Bata (₹200)',
      tollLabel: 'Toll & Parking Expenses (₹)',
      routeLabel: 'Route & Trip Remarks',
      takeOdoPhoto: 'Take / Attach Odometer Photo',
      photoUploaded: 'Odometer Photo Attached',
      onlineStatus: 'Online • Auto-sync active',
      offlineStatus: 'Offline • IndexedDB Queue active',
      shiftDuration: 'Current Duration',
      totalKmRun: 'Total Kilometres',
      backToOffice: 'Office Ledger Grid',
      syncNow: 'Sync Queue',
    },
    ml: {
      appName: 'സ്റ്റാർസിറ്റി ഡ്രൈവർ ഡെസ്ക്',
      driverName: driverInfo?.name || currentUser?.name || 'ഡ്രൈവർ',
      vehicle: vehicleInfo ? `${vehicleInfo.displayRegNo || vehicleInfo.regNo}${vehicleInfo.makeModel ? ` (${vehicleInfo.makeModel})` : ''}` : 'വാഹനം നൽകിയിട്ടില്ല',
      contract: contractInfo?.customerName || contractInfo?.agreementNo || 'No contract duty yet',
      today: new Date().toLocaleDateString('ml-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      statusIdle: 'ഡ്യൂട്ടി ആരംഭിക്കുക',
      statusActive: 'യാത്ര പുരോഗമിക്കുന്നു',
      statusFinished: 'ഡ്യൂട്ടി പൂർത്തിയായി',
      startTripBtn: 'യാത്ര ആരംഭിക്കുക',
      finishTripBtn: 'യാത്ര അവസാനിപ്പിക്കുക',
      startKmLabel: 'തുടക്കത്തിലെ ഓഡോമീറ്റർ (KM)',
      closeKmLabel: 'അവസാനത്തിലെ ഓഡോമീറ്റർ (KM)',
      startTimeLabel: 'തുടങ്ങിയ സമയം',
      closeTimeLabel: 'അവസാനിച്ച സമയം',
      nightBataLabel: 'നൈറ്റ് ബറ്റ (₹200)',
      nightBataSub: 'രാവിലെ 6 ന് മുൻപോ രാത്രി 10 ന് ശേഷമോ ഉള്ള ഡ്യൂട്ടി',
      outstationLabel: 'ഔട്ട്സ്റ്റേഷൻ ബാറ്റ് (₹200)',
      tollLabel: 'ടോൾ / പാർക്കിംഗ് ചെലവ് (₹)',
      routeLabel: 'റൂട്ട് / യാത്ര വിവരങ്ങൾ',
      takeOdoPhoto: 'മീറ്റർ ഫോട്ടോ എടുക്കുക',
      photoUploaded: 'മീറ്റർ ഫോട്ടോ ചേർത്തു',
      onlineStatus: 'ഓൺലൈൻ • ക്ലൗഡ് കണക്റ്റഡ്',
      offlineStatus: 'ഓഫ്‌ലൈൻ • ഫോണിൽ സേവ് ചെയ്തു',
      shiftDuration: 'ഡ്യൂട്ടി സമയം',
      totalKmRun: 'ആകെ ഓടിയ കിലോമീറ്റർ',
      backToOffice: 'ഓഫീസ് ലഡ്ജർ',
      syncNow: 'സിങ്ക് ചെയ്യുക',
    },
  }[lang];

  // Camera file selection & Canvas Compression
  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const MAX_DIM = 1024;

        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        // Compress to JPEG quality 0.75 (< 150 KB)
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        const approxSizeKb = Math.round((compressedDataUrl.length * 3) / 4 / 1024);

        setPhotoDataUrl(compressedDataUrl);
        setPhotoSizeKb(approxSizeKb);
        showToast(`Photo compressed to ${approxSizeKb} KB`);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const SHIFT_KEY = `starciti_driver_shift_${currentUser?.id || 'preview'}`;
  // A started duty survives closing the app or the phone restarting
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SHIFT_KEY) || 'null');
      if (saved?.state === 'on_trip') {
        setShiftState('on_trip');
        setStartKm(saved.startKm || '');
        setStartTime(saved.startTime || '');
      }
    } catch {
      /* storage unavailable */
    }
  }, [SHIFT_KEY]);
  useEffect(() => {
    if (shiftState === 'idle' && !startKm && home.lastCloseKm) setStartKm(String(home.lastCloseKm));
  }, [home.lastCloseKm]);

  const canLog = Boolean(contractId && vehicleInfo);
  useEffect(() => {
    if (!isDriver) return;
    try {
      if (!localStorage.getItem('starciti_driver_help_seen')) {
        setShowHelp(true);
        localStorage.setItem('starciti_driver_help_seen', '1');
      }
    } catch {
      /* storage unavailable */
    }
  }, [isDriver]);

  const handleStartTrip = () => {
    if (!canLog) {
      showToast(lang === 'en' ? 'No vehicle or contract linked yet. Call the office.' : 'വാഹനം/കരാർ ലഭ്യമല്ല. ഓഫീസിൽ വിളിക്കുക.');
      return;
    }
    if (!(Number(startKm) > 0)) {
      showToast(lang === 'en' ? 'Enter the starting odometer reading.' : 'തുടക്ക ഓഡോമീറ്റർ നൽകുക.');
      return;
    }
    setShiftState('on_trip');
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' });
    setStartTime(nowTime);
    try {
      localStorage.setItem(SHIFT_KEY, JSON.stringify({ state: 'on_trip', startKm, startTime: nowTime, date: todayIso }));
    } catch {
      /* storage unavailable */
    }
    showToast(lang === 'en' ? 'Shift started!' : 'ഷിഫ്റ്റ് ആരംഭിച്ചു!');
  };

  const handleFinishTrip = async () => {
    if (!(Number(closeKm) > 0)) {
      showToast(lang === 'en' ? 'Enter the closing odometer reading.' : 'അവസാന ഓഡോമീറ്റർ നൽകുക.');
      return;
    }
    if (Number(closeKm) < Number(startKm)) {
      showToast(lang === 'en' ? 'Closing km cannot be less than starting km.' : 'അവസാന കി.മീ. തുടക്കത്തേക്കാൾ കുറവാകരുത്.');
      return;
    }
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' });
    setShiftState('completed');
    setCloseTime(nowTime);
    // The duty belongs to the day it started, even when it ends after midnight
    let dutyDate = todayIso;
    try {
      const saved = JSON.parse(localStorage.getItem(SHIFT_KEY) || 'null');
      if (saved?.date) dutyDate = saved.date;
    } catch {
      /* ignore */
    }
    try {
      localStorage.removeItem(SHIFT_KEY);
    } catch {
      /* storage unavailable */
    }

    const tripEntry: DayLedgerEntry = {
      date: dutyDate,
      dayStatus: 'RUN',
      vehiclePlate: vehicleInfo?.regNo || vehicleInfo?.displayRegNo || undefined,
      driverName: driverInfo?.name || currentUser?.name,
      driverId: driverInfo?.id,
      startKm: Number(startKm) || null,
      closeKm: Number(closeKm) || null,
      usedKm: computedKm,
      startTime,
      closeTime: nowTime,
      nightBata,
      outstationBata,
      toll: Number(tollAmount) || 0,
      remarks: routeNotes,
      extra: {
        driverPhoneEntry: true,
        hasPhoto: Boolean(photoDataUrl),
        photoSizeKb,
      },
    };

    const queueIt = async (msg: string) => {
      await offlineQueue.enqueue(contractId, tripEntry, photoDataUrl || undefined);
      await refreshQueue();
      showToast(msg);
    };
    if (!isOffline) {
      try {
        await ledgerService.saveEntryToDb(contractId, tripEntry);
        ledgerService.saveEntry(contractId, dutyDate.slice(0, 7), tripEntry);
        showToast(lang === 'en' ? 'Duty saved to the office ledger.' : 'ഡ്യൂട്ടി രേഖപ്പെടുത്തി ഓഫീസിലേക്ക് അയച്ചു!');
      } catch {
        await queueIt(lang === 'en' ? 'Could not reach the office. Saved on this phone; it will send when online.' : 'ഫോണിൽ സേവ് ചെയ്തു; നെറ്റ് വരുമ്പോൾ അയയ്ക്കും.');
      }
      return;
    }
    if (isOffline) {
      // Save directly to real IndexedDB offline queue
      await offlineQueue.enqueue(contractId, tripEntry, photoDataUrl || undefined);
      await refreshQueue();
      showToast(
        lang === 'en'
          ? 'Offline mode: Trip saved in IndexedDB queue on phone!'
          : 'ഓഫ്‌ലൈൻ ക്യൂവിൽ സേവ് ചെയ്തു'
      );
    } else {
      // Synchronize directly to ledgerService / Supabase
      ledgerService.saveEntry(contractId, todayIso.slice(0, 7), tripEntry);
      // Previously only kept on the phone; now written to the office ledger in the database
      await ledgerService.saveEntryToDb(contractId, tripEntry).catch(() => undefined);
      showToast(
        lang === 'en'
          ? 'Trip completed & synced to office ledger!'
          : 'ഡ്യൂട്ടി രേഖപ്പെടുത്തി ഓഫീസിലേക്ക് അയച്ചു!'
      );
    }
  };

  const handleSyncNow = async () => {
    setIsSyncing(true);
    const result = await offlineQueue.syncAll(async (item) => {
      // Sync item to ledger
      ledgerService.saveEntry(item.contractId, item.entry.date.slice(0, 7), item.entry);
      try {
        await ledgerService.saveEntryToDb(item.contractId, item.entry);
        return true;
      } catch {
        return false;
      }
    });
    await refreshQueue();
    setIsSyncing(false);
    showToast(`Synced ${result.synced} offline trips with office`);
  };

  const computedKm = Math.max(0, Number(closeKm) - Number(startKm));
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (shiftState !== 'on_trip') return;
    const id = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(id);
  }, [shiftState]);
  const nowHHMM = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`;
  const durationText = startTime ? formatDuration(dutyMinutes(startTime, closeTime || nowHHMM)) : '0:00';

  return (
    <div className="max-w-md mx-auto min-h-screen bg-gray-50 flex flex-col justify-between border-x border-gray-200 shadow-xl font-sans">
      {/* Hidden native camera / file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoCapture}
      />

      {/* Toast Alert */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-900 text-white px-4 py-2.5 rounded-full shadow-lg text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Top Mobile Bar */}
      <div className="bg-emerald-900 text-white p-4 sticky top-0 z-20 shadow-md">
        <div className="flex items-center justify-between mb-2">
          {onBackToOffice ? (
            <button
              onClick={onBackToOffice}
              className="flex items-center gap-1 text-xs text-emerald-200 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.backToOffice}</span>
            </button>
          ) : (
            <button
              onClick={() => logout()}
              className="flex items-center gap-1 text-xs text-emerald-200 hover:text-white transition min-h-[36px]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'en' ? 'Sign out' : 'സൈൻ ഔട്ട്'}</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            {/* Language Switcher Pill */}
            <button
              onClick={() => setLang((l) => (l === 'en' ? 'ml' : 'en'))}
              className="flex items-center gap-1 bg-emerald-800/80 hover:bg-emerald-700 px-2.5 py-1 rounded-full text-xs font-semibold border border-emerald-700 transition"
              title="Toggle English / Malayalam"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'മലയാളം' : 'English'}</span>
            </button>

            <button
              onClick={() => setShowHelp(true)}
              aria-label={lang === 'en' ? 'Help' : 'സഹായം'}
              className="flex items-center gap-1 bg-emerald-800/80 hover:bg-emerald-700 px-2.5 py-1 rounded-full text-xs font-semibold border border-emerald-700 transition"
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Help' : 'സഹായം'}</span>
            </button>
          </div>
        </div>

        <div>
          <h1 className="text-lg font-bold font-display">{t.appName}</h1>
          <div className="flex items-center justify-between text-xs text-emerald-200 mt-0.5">
            <span className="font-medium">{t.driverName}</span>
            <span>{t.today}</span>
          </div>
        </div>
      </div>

      {/* Offline Queue Sync Bar if items queued */}
      {queuedTrips.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 p-2.5 px-4 flex items-center justify-between text-xs text-amber-900">
          <span className="font-semibold">
            {queuedTrips.length} offline trip(s) pending sync in IndexedDB
          </span>
          <button
            onClick={handleSyncNow}
            disabled={isSyncing || isOffline}
            className="flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-[11px] font-bold transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : t.syncNow}</span>
          </button>
        </div>
      )}

      {/* Main Form Body */}
      <div className="p-4 flex-1 space-y-4">
        {(homeError || (isDriver && home.driver && !canLog)) && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-xl p-3 text-xs flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {homeError ||
                (!vehicleInfo
                  ? lang === 'en'
                    ? 'No vehicle is assigned to you yet. Call the office before starting a duty.'
                    : 'നിങ്ങൾക്ക് വാഹനം നൽകിയിട്ടില്ല. ഓഫീസിൽ വിളിക്കുക.'
                  : lang === 'en'
                  ? 'Your vehicle is not on a contract yet. Call the office before starting a duty.'
                  : 'വാഹനം ഒരു കരാറിലും ഇല്ല. ഓഫീസിൽ വിളിക്കുക.')}
            </span>
          </div>
        )}

        {isDriver && (
          <section aria-labelledby="my-bookings" className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
            <h2 id="my-bookings" className="text-[10px] uppercase font-bold text-gray-600 tracking-wider flex items-center gap-1.5 mb-2">
              <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'en' ? 'My bookings (next 3 days)' : 'എന്റെ ബുക്കിംഗുകൾ'}
            </h2>
            {home.bookings.length === 0 ? (
              <p className="text-xs text-gray-600">{lang === 'en' ? 'No bookings from the office.' : 'ബുക്കിംഗുകൾ ഇല്ല.'}</p>
            ) : (
              <ul className="space-y-2">
                {home.bookings.map((b) => (
                  <li key={b.id} className="border border-gray-100 rounded-lg p-2.5 text-xs">
                    <div className="flex justify-between font-bold text-gray-900">
                      <span>
                        {b.pickupDateTime
                          ? new Date(b.pickupDateTime).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                          : '—'}
                      </span>
                      <span className="font-mono text-gray-600">{b.bookingNumber}</span>
                    </div>
                    <p className="mt-0.5">
                      {b.pickupAddress || '—'}
                      {b.destination ? ` → ${b.destination}` : ''}
                    </p>
                    <p className="mt-0.5 text-gray-700 flex items-center gap-2">
                      <span>{b.customerName}</span>
                      {b.customerPhone && (
                        <a href={`tel:${b.customerPhone}`} className="inline-flex items-center gap-1 text-emerald-800 font-semibold underline">
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          {b.customerPhone}
                        </a>
                      )}
                    </p>
                    {b.specialInstructions && <p className="mt-0.5 text-amber-800">{b.specialInstructions}</p>}
                    {b.status === 'running' && (
                      <p className="mt-1 text-emerald-800 font-semibold">
                        {lang === 'en' ? 'Trip running' : 'യാത്ര പുരോഗമിക്കുന്നു'} · {lang === 'en' ? 'started' : 'ആരംഭം'} {b.openingTime} · {b.openingKm} km
                      </p>
                    )}
                    {tripForm?.id === b.id ? (
                      <div className="mt-2 space-y-2 border-t border-gray-100 pt-2">
                        <label className="block font-semibold">
                          {tripForm.action === 'start' ? t.startKmLabel : t.closeKmLabel}
                          <input
                            type="number"
                            inputMode="numeric"
                            value={tripForm.km}
                            onChange={(e) => setTripForm({ ...tripForm, km: e.target.value })}
                            className="mt-1 w-full text-lg font-mono px-3 py-2 border border-gray-300 rounded-lg min-h-[44px]"
                          />
                        </label>
                        {tripForm.action === 'finish' && (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block font-semibold">
                                {lang === 'en' ? 'Toll ₹' : 'ടോൾ ₹'}
                                <input type="number" inputMode="numeric" value={tripForm.toll} onChange={(e) => setTripForm({ ...tripForm, toll: e.target.value })} className="mt-1 w-full font-mono px-3 py-2 border border-gray-300 rounded-lg min-h-[44px]" />
                              </label>
                              <label className="block font-semibold">
                                {lang === 'en' ? 'Parking ₹' : 'പാർക്കിംഗ് ₹'}
                                <input type="number" inputMode="numeric" value={tripForm.parking} onChange={(e) => setTripForm({ ...tripForm, parking: e.target.value })} className="mt-1 w-full font-mono px-3 py-2 border border-gray-300 rounded-lg min-h-[44px]" />
                              </label>
                            </div>
                            <label className="block font-semibold">
                              {lang === 'en' ? 'Notes for the office' : 'ഓഫീസിനുള്ള കുറിപ്പ്'}
                              <input value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg min-h-[44px]" />
                            </label>
                          </>
                        )}
                        <div className="flex gap-2">
                          <button onClick={() => setTripForm(null)} className="flex-1 py-2.5 border border-gray-300 rounded-lg font-semibold min-h-[44px]">
                            {lang === 'en' ? 'Cancel' : 'റദ്ദാക്കുക'}
                          </button>
                          <button
                            disabled={tripBusy}
                            onClick={async () => {
                              const km = Number(tripForm.km);
                              if (!(km > 0)) return showToast(lang === 'en' ? 'Enter the odometer reading.' : 'ഓഡോമീറ്റർ നൽകുക.');
                              if (tripForm.action === 'finish' && km < Number(b.openingKm || 0)) {
                                return showToast(lang === 'en' ? 'Closing km cannot be less than starting km.' : 'അവസാന കി.മീ. തുടക്കത്തേക്കാൾ കുറവാകരുത്.');
                              }
                              const d = new Date();
                              const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                              setTripBusy(true);
                              try {
                                await DriverAppService.bookingTrip(b.id, tripForm.action, km, time, {
                                  toll: Number(tripForm.toll) || 0,
                                  parking: Number(tripForm.parking) || 0,
                                  notes: tripForm.notes.trim(),
                                });
                                showToast(
                                  tripForm.action === 'start'
                                    ? lang === 'en' ? 'Trip started. The office can see it.' : 'യാത്ര ആരംഭിച്ചു.'
                                    : lang === 'en' ? 'Trip finished and sent to the office.' : 'യാത്ര പൂർത്തിയായി, ഓഫീസിലേക്ക് അയച്ചു.'
                                );
                                setTripForm(null);
                                await reloadHome();
                              } catch (e: any) {
                                showToast(e.message || (lang === 'en' ? 'Could not reach the office. Try again.' : 'വീണ്ടും ശ്രമിക്കുക.'));
                              } finally {
                                setTripBusy(false);
                              }
                            }}
                            className="flex-1 py-2.5 bg-emerald-700 text-white rounded-lg font-bold min-h-[44px] disabled:opacity-50"
                          >
                            {tripForm.action === 'start' ? (lang === 'en' ? 'Start trip' : 'ആരംഭിക്കുക') : lang === 'en' ? 'Finish trip' : 'അവസാനിപ്പിക്കുക'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      !tripForm && (
                        <button
                          onClick={() =>
                            setTripForm({
                              id: b.id,
                              action: b.status === 'running' ? 'finish' : 'start',
                              km: b.status === 'running' ? '' : String(home.lastCloseKm || ''),
                              toll: '',
                              parking: '',
                              notes: '',
                            })
                          }
                          disabled={isOffline}
                          className={`mt-2 w-full py-2.5 rounded-lg font-bold min-h-[44px] disabled:opacity-50 ${b.status === 'running' ? 'bg-emerald-800 text-white' : 'bg-emerald-50 border border-emerald-300 text-emerald-900'}`}
                        >
                          {b.status === 'running' ? (lang === 'en' ? 'Finish this trip' : 'ഈ യാത്ര അവസാനിപ്പിക്കുക') : lang === 'en' ? 'Start this trip' : 'ഈ യാത്ര ആരംഭിക്കുക'}
                        </button>
                      )
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {/* Vehicle & Assignment Card */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-lg">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-gray-600 tracking-wider block">
                {t.contract}
              </span>
              <h2 className="text-sm font-bold text-gray-900 font-mono">{t.vehicle}</h2>
            </div>
          </div>

          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
              shiftState === 'on_trip'
                ? 'bg-emerald-800 text-white shadow-xs'
                : shiftState === 'completed'
                ? 'bg-blue-800 text-white shadow-xs'
                : 'bg-gray-800 text-white shadow-xs'
            }`}
          >
            {shiftState === 'on_trip' ? t.statusActive : shiftState === 'completed' ? t.statusFinished : t.statusIdle}
          </span>
        </div>

        {/* Live Metrics Meter if Shift Active or Completed */}
        {shiftState !== 'idle' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-emerald-950 text-emerald-300 p-3.5 rounded-xl shadow-xs">
              <span className="text-[10px] uppercase tracking-wider text-emerald-400/80 font-bold block flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5" />
                {t.totalKmRun}
              </span>
              <span className="text-2xl font-bold font-mono text-white mt-1 block">
                {computedKm} <span className="text-xs font-normal text-emerald-400">KM</span>
              </span>
            </div>

            <div className="bg-emerald-900 text-emerald-200 p-3.5 rounded-xl shadow-xs">
              <span className="text-[10px] uppercase tracking-wider text-emerald-300/80 font-bold block flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {t.shiftDuration}
              </span>
              <span className="text-2xl font-bold font-mono text-white mt-1 block">
                {durationText} <span className="text-xs font-normal text-emerald-300">HRS</span>
              </span>
            </div>
          </div>
        )}

        {/* Big Touch Targets Odometer Card */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-gray-700 block flex items-center justify-between">
              <span>{t.startKmLabel}</span>
              <span className="text-[11px] font-medium text-gray-700">{startTime}</span>
            </label>
            <div className="relative">
              <input
                type="number"
                value={startKm}
                disabled={shiftState !== 'idle'}
                onChange={(e) => setStartKm(e.target.value)}
                className="w-full text-xl font-bold font-mono px-4 py-3 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100 disabled:text-gray-600 min-h-[48px]"
                inputMode="numeric"
                aria-label={t.startKmLabel}
                placeholder="e.g. 155622"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-gray-700 block flex items-center justify-between">
              <span>{t.closeKmLabel}</span>
              <span className="text-[11px] font-medium text-gray-700">{closeTime}</span>
            </label>
            <div className="relative">
              <input
                type="number"
                value={closeKm}
                onChange={(e) => setCloseKm(e.target.value)}
                className="w-full text-xl font-bold font-mono px-4 py-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 min-h-[48px]"
                inputMode="numeric"
                aria-label={t.closeKmLabel}
                disabled={shiftState !== 'on_trip'}
                placeholder={shiftState === 'on_trip' ? 'e.g. 155670' : ''}
              />
            </div>
          </div>

          {/* Real Camera Capture & Image Preview */}
          <div className="pt-1">
            {photoDataUrl ? (
              <div className="relative border border-emerald-300 bg-emerald-50/50 rounded-xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={photoDataUrl}
                    alt="Odometer preview"
                    className="w-14 h-14 object-cover rounded-lg border border-emerald-200"
                  />
                  <div>
                    <span className="text-xs font-bold text-emerald-900 block flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {t.photoUploaded}
                    </span>
                    <span className="text-[10px] text-gray-500 font-mono">
                      Compressed: {photoSizeKb} KB
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoSizeKb(null);
                  }}
                  className="p-1.5 text-gray-400 hover:text-red-600 transition"
                  title="Remove photo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 px-3 border border-dashed border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 active:bg-gray-100 transition min-h-[48px]"
              >
                <Camera className="w-4 h-4 text-emerald-700" />
                <span>{t.takeOdoPhoto}</span>
              </button>
            )}
          </div>
        </div>

        {/* Allowances & Expenses Card */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs space-y-3">
          <span className="text-[10px] uppercase font-bold text-gray-600 tracking-wider block">
            Bata & Additional Expenses
          </span>

          {/* Night Bata Toggle */}
          <label className="flex items-start gap-3 p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50 cursor-pointer min-h-[48px] select-none">
            <input
              type="checkbox"
              checked={nightBata}
              onChange={(e) => setNightBata(e.target.checked)}
              className="h-5 w-5 rounded text-emerald-600 focus:ring-emerald-500 mt-0.5"
            />
            <div className="flex-1">
              <span className="text-xs font-bold text-gray-900 block flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                {t.nightBataLabel}
              </span>
              <span className="text-[11px] text-gray-700 leading-tight block">{t.nightBataSub}</span>
            </div>
          </label>

          {/* Outstation Bata Toggle */}
          <label className="flex items-start gap-3 p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50 cursor-pointer min-h-[48px] select-none">
            <input
              type="checkbox"
              checked={outstationBata}
              onChange={(e) => setOutstationBata(e.target.checked)}
              className="h-5 w-5 rounded text-emerald-600 focus:ring-emerald-500 mt-0.5"
            />
            <div className="flex-1">
              <span className="text-xs font-bold text-gray-900 block flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-600" />
                {t.outstationLabel}
              </span>
            </div>
          </label>

          {/* Toll & Parking */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 block flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 text-gray-400" />
              <span>{t.tollLabel}</span>
            </label>
            <input
              type="number"
              value={tollAmount}
              onChange={(e) => setTollAmount(e.target.value)}
              className="w-full text-sm font-mono px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-1 focus:ring-emerald-500 min-h-[44px]"
              placeholder="e.g. 600"
            />
          </div>

          {/* Route Remarks */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-700 block">
              <span>{t.routeLabel}</span>
            </label>
            <input
              type="text"
              value={routeNotes}
              onChange={(e) => setRouteNotes(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-1 focus:ring-emerald-500 min-h-[44px]"
              placeholder="Site trips, Kattakada, Kanyakumari..."
            />
          </div>
        </div>
      </div>

      {/* Bottom Sticky Action Bar (48px+ Touch Target) */}
      <div className="p-4 bg-white border-t border-gray-200 sticky bottom-0 z-20 space-y-2">
        {shiftState === 'idle' ? (
          <button
            onClick={handleStartTrip}
            disabled={isDriver && !canLog}
            className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-2 min-h-[48px] disabled:opacity-50"
          >
            <Car className="w-5 h-5" />
            <span>{t.startTripBtn}</span>
          </button>
        ) : (
          <button
            onClick={handleFinishTrip}
            className="w-full py-3.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-2 min-h-[48px]"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{t.finishTripBtn}</span>
          </button>
        )}

        <button
          onClick={() => setShowFuel(true)}
          disabled={!vehicleInfo}
          className="w-full py-2.5 border border-amber-300 bg-amber-50 text-amber-900 rounded-xl text-xs font-bold flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-50"
        >
          <Fuel className="w-4 h-4" aria-hidden="true" />
          <span>{lang === 'en' ? 'Log fuel' : 'ഇന്ധനം രേഖപ്പെടുത്തുക'}</span>
        </button>

        <div className="flex items-center justify-between text-[11px] text-gray-700 pt-1">
          <span className="flex items-center gap-1">
            {isOffline ? (
              <>
                <WifiOff className="w-3 h-3 text-amber-500" />
                <span className="text-amber-700 font-semibold">{t.offlineStatus}</span>
              </>
            ) : (
              <>
                <Wifi className="w-3 h-3 text-emerald-600" />
                <span className="text-emerald-700 font-semibold">{t.onlineStatus}</span>
              </>
            )}
          </span>

          <span className="text-[10px] text-gray-700 font-medium">
            {photoDataUrl ? 'Photo ready' : 'No photo'}
          </span>
        </div>
      </div>
      {showFuel && (
        <DriverFuelLogModal driverId={driverInfo?.id} vehicleId={vehicleInfo?.id} onClose={() => setShowFuel(false)} />
      )}
      {showHelp && <DriverHelpSheet lang={lang} onClose={() => setShowHelp(false)} />}
    </div>
  );
};
