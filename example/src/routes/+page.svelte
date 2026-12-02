<script lang="ts">
  import { Button, Card, CardContent, CardHeader, CardTitle } from "tallao";
</script>

<svelte:head><title>tallao Studio example</title></svelte:head>

<main style="max-width: 40rem; margin: 3rem auto; padding: 0 1rem; display: grid; gap: 1rem">
  <h1>Release checklist</h1>
  <p>Click "Studio" at the bottom right, pick an element and say what should change.</p>
  <Card>
    <CardHeader>
      <CardTitle>Nightly build</CardTitle>
    </CardHeader>
    <CardContent>
      <p>184 of 187 checks passed.</p>
      <Button size="sm">Re-run</Button>
    </CardContent>
  </Card>
</main>
