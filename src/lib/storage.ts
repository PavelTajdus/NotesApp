// Utility funkce pro ukládání poznámek do prohlížeče

export interface Note {
	id: string;
	content: string;
	type: 'text' | 'audio';
	timestamp: Date;
	audioUrl?: string;
	audioData?: ArrayBuffer; // Pro offline ukládání audio
}

const STORAGE_KEY = 'mujnotes_notes';
const DB_NAME = 'MujNotesDB';
const DB_VERSION = 1;
const AUDIO_STORE = 'audioFiles';

// localStorage pro textové poznámky
export function saveNotesToLocalStorage(notes: Note[]): void {
	try {
		const notesForStorage = notes.map(note => ({
			...note,
			timestamp: note.timestamp.toISOString(), // Převedeme Date na string
			audioUrl: undefined // Audio URL neukládáme, jen data
		}));
		localStorage.setItem(STORAGE_KEY, JSON.stringify(notesForStorage));
		console.log('Poznámky uloženy do localStorage');
	} catch (error) {
		console.error('Chyba při ukládání do localStorage:', error);
	}
}

export function loadNotesFromLocalStorage(): Note[] {
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		if (!stored) return [];
		
		const parsed = JSON.parse(stored);
		return parsed.map((note: any) => ({
			...note,
			timestamp: new Date(note.timestamp) // Převedeme string zpět na Date
		}));
	} catch (error) {
		console.error('Chyba při načítání z localStorage:', error);
		return [];
	}
}

// IndexedDB pro audio soubory
class AudioStorage {
	private db: IDBDatabase | null = null;

	async init(): Promise<void> {
		if (this.db) return; // Už je inicializované
		
		return new Promise((resolve, reject) => {
			console.log('Inicializuji IndexedDB...');
			const request = indexedDB.open(DB_NAME, DB_VERSION);
			
			request.onerror = () => {
				console.error('Chyba při otevírání IndexedDB:', request.error);
				reject(request.error);
			};
			
			request.onsuccess = () => {
				this.db = request.result;
				console.log('IndexedDB úspěšně otevřeno');
				resolve();
			};
			
			request.onupgradeneeded = () => {
				console.log('Upgrading IndexedDB...');
				const db = request.result;
				if (!db.objectStoreNames.contains(AUDIO_STORE)) {
					console.log('Vytvářím object store pro audio...');
					db.createObjectStore(AUDIO_STORE, { keyPath: 'id' });
				}
			};
		});
	}

	async saveAudio(id: string, audioBlob: Blob): Promise<void> {
		if (!this.db) await this.init();
		
		// Převedeme Blob na ArrayBuffer před vytvořením transakce
		const arrayBuffer = await audioBlob.arrayBuffer();
		
		return new Promise((resolve, reject) => {
			const transaction = this.db!.transaction([AUDIO_STORE], 'readwrite');
			const store = transaction.objectStore(AUDIO_STORE);
			
			const request = store.put({
				id,
				data: arrayBuffer,
				type: audioBlob.type
			});
			
			request.onsuccess = () => {
				console.log(`Audio ${id} uloženo do IndexedDB`);
				resolve();
			};
			request.onerror = () => {
				console.error(`Chyba při ukládání audio ${id}:`, request.error);
				reject(request.error);
			};
			
			transaction.onerror = () => {
				console.error(`Transakce selhala pro ${id}:`, transaction.error);
				reject(transaction.error);
			};
		});
	}

	async loadAudio(id: string): Promise<string | null> {
		if (!this.db) await this.init();
		
		return new Promise((resolve, reject) => {
			const transaction = this.db!.transaction([AUDIO_STORE], 'readonly');
			const store = transaction.objectStore(AUDIO_STORE);
			const request = store.get(id);
			
			request.onsuccess = () => {
				if (request.result) {
					try {
						// Převedeme ArrayBuffer zpět na Blob a vytvoříme URL
						const blob = new Blob([request.result.data], { type: request.result.type });
						const url = URL.createObjectURL(blob);
						console.log(`Audio URL vytvořeno pro ${id}: ${url}`);
						resolve(url);
					} catch (error) {
						console.error(`Chyba při vytváření blob URL pro ${id}:`, error);
						resolve(null);
					}
				} else {
					console.warn(`Audio nenalezeno v IndexedDB pro ID: ${id}`);
					resolve(null);
				}
			};
			
			request.onerror = () => {
				console.error(`Chyba při načítání audio ${id}:`, request.error);
				reject(request.error);
			};
			
			transaction.onerror = () => {
				console.error(`Transakce selhala při načítání ${id}:`, transaction.error);
				reject(transaction.error);
			};
		});
	}

	async deleteAudio(id: string): Promise<void> {
		if (!this.db) await this.init();
		
		return new Promise((resolve, reject) => {
			const transaction = this.db!.transaction([AUDIO_STORE], 'readwrite');
			const store = transaction.objectStore(AUDIO_STORE);
			const request = store.delete(id);
			
			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	}
}

export const audioStorage = new AudioStorage();

// Utility pro detekci online/offline stavu
export function isOnline(): boolean {
	return navigator.onLine;
}

export function onOnlineStatusChange(callback: (isOnline: boolean) => void): () => void {
	const handleOnline = () => callback(true);
	const handleOffline = () => callback(false);
	
	window.addEventListener('online', handleOnline);
	window.addEventListener('offline', handleOffline);
	
	// Vrátíme cleanup funkci
	return () => {
		window.removeEventListener('online', handleOnline);
		window.removeEventListener('offline', handleOffline);
	};
}