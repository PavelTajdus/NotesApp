<script lang="ts">
	import { Button } from "$lib/components/ui/button";
	import { Card, CardContent } from "$lib/components/ui/card";
	import { Textarea } from "$lib/components/ui/textarea";
	import { onMount, onDestroy } from "svelte";
	import { 
		saveNotesToLocalStorage, 
		loadNotesFromLocalStorage, 
		audioStorage,
		isOnline,
		onOnlineStatusChange,
		type Note 
	} from "$lib/storage";

	let notes: Note[] = $state([]);
	let currentNote = $state('');
	let isRecording = $state(false);
	let mediaRecorder: MediaRecorder | null = null;
	let audioChunks: Blob[] = [];
	let isOnlineStatus = $state(true);
	let cleanupOnlineListener: (() => void) | null = null;

	function addTextNote() {
		if (currentNote.trim()) {
			const note: Note = {
				id: crypto.randomUUID(),
				content: currentNote.trim(),
				type: 'text',
				timestamp: new Date()
			};
			notes.push(note);
			notes = [...notes]; // Trigger reactivity
			currentNote = '';
			
			// Automaticky uložit do localStorage
			saveNotesToLocalStorage(notes);
		}
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			addTextNote();
		}
	}

	async function startRecording() {
		console.log('Spouštím nahrávání...');
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ 
				audio: {
					echoCancellation: true,      // Potlačení ozvěny
					noiseSuppression: true,      // Potlačení šumu
					autoGainControl: true,       // Automatické zesílení
					sampleRate: 16000,           // 16kHz je optimální pro řeč (místo 44.1kHz pro hudbu)
					channelCount: 1              // Mono je dostatečné pro řeč
				} 
			});
			console.log('Mikrofon povolen s optimalizací pro řeč');
			
			// Použijeme pouze MP4/AAC - funguje všude včetně mobilů
			let options = {};
			
			if (MediaRecorder.isTypeSupported('audio/mp4')) {
				options = { 
					mimeType: 'audio/mp4',
					audioBitsPerSecond: 96000    // Trochu vyšší kvalita pro lepší přehrávání
				};
				console.log('Používám MP4/AAC - univerzální kompatibilita (PC + mobily)');
			} else {
				// Fallback pro starší prohlížeče
				console.log('MP4 není podporováno, používám výchozí formát');
				options = { audioBitsPerSecond: 96000 };
			}
			
			mediaRecorder = new MediaRecorder(stream, options);
			const recorder = mediaRecorder; // capture non-null reference
			console.log('MediaRecorder vytvořen s:', recorder.mimeType);
			audioChunks = [];
			
			recorder.ondataavailable = (event) => {
				console.log('Audio chunk přijat:', event.data.size);
				audioChunks.push(event.data);
			};
			
			recorder.onstop = async () => {
				console.log('Nahrávání zastaveno, zpracovávám...');
				
				// Použijeme správný MIME typ podle toho, co MediaRecorder skutečně vytváří
				const mimeType = recorder.mimeType || 'audio/mp4';
				const audioBlob = new Blob(audioChunks, { type: mimeType });
				console.log('Audio blob vytvořen:', audioBlob.size, 'bytes, typ:', mimeType);
				
				const audioUrl = URL.createObjectURL(audioBlob);
				console.log('Audio URL vytvořeno:', audioUrl);
				
				const note: Note = {
					id: crypto.randomUUID(),
					content: `Hlasová poznámka (${Math.round(audioBlob.size / 1024)}KB)`,
					type: 'audio',
					timestamp: new Date(),
					audioUrl
				};
				
				console.log('Vytvořena nová audio poznámka:', note.id);
				
				// Uložit audio do IndexedDB pro offline přístup
				try {
					await audioStorage.saveAudio(note.id, audioBlob);
					console.log('Audio uloženo do IndexedDB:', note.id);
				} catch (error) {
					console.error('Chyba při ukládání audia:', error);
				}
				
				notes.push(note);
				notes = [...notes]; // Trigger reactivity
				console.log('Poznámka přidána, celkem poznámek:', notes.length);
				console.log('Aktuální seznam poznámek:', notes.map(n => ({id: n.id, type: n.type, hasAudioUrl: !!n.audioUrl})));
				
				// Uložit metadata poznámek do localStorage
				saveNotesToLocalStorage(notes);
				console.log('Metadata uložena do localStorage');
				
				// Zastavit stream
				stream.getTracks().forEach(track => track.stop());
			};
			
			recorder.start();
			isRecording = true;
			console.log('Nahrávání začalo');
		} catch (error) {
			console.error('Chyba při přístupu k mikrofonu:', error);
			alert('Nepodařilo se získat přístup k mikrofonu. Povolte prosím přístup k mikrofonu v nastavení prohlížeče.');
		}
	}

	function stopRecording() {
		if (mediaRecorder && mediaRecorder.state === 'recording') {
			mediaRecorder.stop();
			isRecording = false;
		}
	}

	function formatTime(date: Date): string {
		return date.toLocaleTimeString('cs-CZ', { 
			hour: '2-digit', 
			minute: '2-digit' 
		});
	}

	async function deleteNote(noteId: string) {
		console.log('Mažu poznámku:', noteId);
		
		// Najdeme poznámku
		const noteIndex = notes.findIndex(note => note.id === noteId);
		if (noteIndex === -1) return;
		
		const note = notes[noteIndex];
		
		// Pokud je to audio poznámka, smažeme i audio soubor z IndexedDB
		if (note.type === 'audio') {
			try {
				await audioStorage.deleteAudio(noteId);
				console.log('Audio soubor smazán z IndexedDB');
			} catch (error) {
				console.error('Chyba při mazání audio souboru:', error);
			}
		}
		
		// Odebereme poznámku ze seznamu
		notes.splice(noteIndex, 1);
		notes = [...notes]; // Trigger reactivity
		
		// Aktualizujeme localStorage
		saveNotesToLocalStorage(notes);
		console.log('Poznámka smazána, zbývá:', notes.length);
	}

	// Načíst uložené poznámky při startu
	onMount(async () => {
		console.log('Načítám uložené poznámky...');
		
		try {
			// Inicializovat audioStorage
			await audioStorage.init();
			console.log('AudioStorage inicializováno');
		} catch (error) {
			console.error('Chyba při inicializaci audioStorage:', error);
		}
		
		// Načíst textové poznámky z localStorage
		const savedNotes = loadNotesFromLocalStorage();
		console.log(`Načteno ${savedNotes.length} poznámek z localStorage`);
		
		// Pro audio poznámky načíst URL z IndexedDB
		for (const note of savedNotes) {
			if (note.type === 'audio') {
				try {
					console.log(`Načítám audio pro poznámku ${note.id}`);
					const audioUrl = await audioStorage.loadAudio(note.id);
					if (audioUrl) {
						note.audioUrl = audioUrl;
						console.log(`Audio URL načteno pro ${note.id}`);
					} else {
						console.warn(`Audio URL nenalezeno pro ${note.id}`);
					}
				} catch (error) {
					console.error(`Chyba při načítání audia ${note.id}:`, error);
				}
			}
		}
		
		notes = savedNotes;
		console.log(`Zobrazuji ${savedNotes.length} poznámek`);
		
		// Nastavit online/offline listener
		isOnlineStatus = isOnline();
		cleanupOnlineListener = onOnlineStatusChange((online) => {
			isOnlineStatus = online;
			console.log(`Stav připojení: ${online ? 'ONLINE' : 'OFFLINE'}`);
		});
	});

	// Cleanup při unmount
	onDestroy(() => {
		if (cleanupOnlineListener) {
			cleanupOnlineListener();
		}
	});
</script>

<div class="w-full max-w-2xl mx-auto">
	<Card class="shadow-lg">
		<CardContent class="p-4 sm:p-6">
			<!-- Online/Offline indikátor -->
			<div class="flex items-center justify-between mb-4">
				<div class="flex items-center gap-2 text-xs">
					<div class={`w-2 h-2 rounded-full ${isOnlineStatus ? 'bg-green-500' : 'bg-red-500'}`}></div>
					<span class="text-muted-foreground">
						{isOnlineStatus ? '🌐 Online' : '📱 Offline'} - poznámky se ukládají lokálně
					</span>
				</div>
				<span class="text-xs text-muted-foreground">
					💾 {notes.length} {notes.length === 1 ? 'poznámka' : notes.length < 5 ? 'poznámky' : 'poznámek'}
				</span>
			</div>
			
			<div class="space-y-4">
			<!-- Zobrazení poznámek -->
			<div class="space-y-3 max-h-96 overflow-y-auto">
				{#each notes as note (note.id)}
					<div class="p-4 bg-muted/50 rounded-lg border">
						<div class="flex justify-between items-start gap-3">
							<div class="flex-1">
								{#if note.type === 'text'}
									<p class="text-sm whitespace-pre-wrap leading-relaxed">{note.content}</p>
								{:else if note.type === 'audio'}
									<div class="space-y-3">
										<p class="text-sm text-muted-foreground flex items-center gap-2">
											🎙️ {note.content}
										</p>
										{#if note.audioUrl}
											<audio 
												controls 
												class="w-full h-10 rounded-md" 
												preload="metadata"
												src={note.audioUrl}
												onerror={(e) => {
				console.error('Chyba při přehrávání audio:', e);
				const target = e.currentTarget as HTMLAudioElement | null;
				if (!target) return;
				target.style.display = 'none';
				const errorMsg = target.parentElement?.querySelector('.audio-error');
													if (!errorMsg) {
														const div = document.createElement('div');
														div.className = 'audio-error text-xs text-red-500 p-2 bg-red-50 rounded';
														div.textContent = '⚠️ Chyba přehrávání - zkuste nahrát novou poznámku';
					target.parentElement?.appendChild(div);
													}
												}}
											>
												Váš prohlížeč nepodporuje přehrávání MP4 audia.
											</audio>
										{:else}
											<p class="text-xs text-muted-foreground">🔄 Načítání audia...</p>
										{/if}
									</div>
								{/if}
							</div>
							<div class="flex flex-col items-end gap-2">
								<span class="text-xs text-muted-foreground/70 font-mono">
									{formatTime(note.timestamp)}
								</span>
								<Button
									variant="ghost"
									size="sm"
									onclick={() => deleteNote(note.id)}
									class="h-6 w-6 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
								>
									🗑️
								</Button>
							</div>
						</div>
					</div>
				{/each}
				
				{#if notes.length === 0}
					<div class="text-center py-12">
						<div class="mb-4 text-4xl">📝</div>
						<p class="text-muted-foreground text-sm">
							Zatím nemáte žádné poznámky.<br>
							Začněte psaním nebo nahráním zvukové zprávy.
						</p>
					</div>
				{/if}
			</div>

			<!-- Input pro novou poznámku -->
			<div class="space-y-3">
				<Textarea
					bind:value={currentNote}
					placeholder="Napište svou poznámku..."
					onkeydown={handleKeyDown}
					rows={2}
				/>
				
				<div class="flex flex-col sm:flex-row gap-2 sm:justify-end items-stretch sm:items-center">
					<Button
						variant="outline"
						onclick={isRecording ? stopRecording : startRecording}
						class={isRecording ? "bg-red-50 border-red-200 text-red-700" : ""}
					>
						{isRecording ? "⏹️ Zastavit nahrávání" : "🎤 Nahrát zvuk"}
					</Button>
					
					<Button onclick={addTextNote} disabled={!currentNote.trim()}>
						📝 Přidat poznámku
					</Button>
				</div>
			</div>
			</div>
		</CardContent>
	</Card>
</div>