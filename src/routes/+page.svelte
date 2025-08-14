<script lang="ts">
	import ChatWindow from "$lib/components/ChatWindow.svelte";
</script>

<svelte:head>
	<title>MujNotes - Jednoduché poznámky</title>
	<meta name="description" content="Minimalistická aplikace pro textové a zvukové poznámky" />
</svelte:head>

<main class="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8">
	<div class="w-full">
		<!-- Hlavička -->
		<div class="text-center mb-8">
			<h1 class="text-4xl font-semibold mb-3 tracking-tight">
				MujNotes
			</h1>
			<p class="text-muted-foreground">
				Jednoduché poznámky, kdykoliv a kdekoliv
			</p>
		</div>

		<!-- Chat okno -->
		<ChatWindow />
	</div>
</main>
