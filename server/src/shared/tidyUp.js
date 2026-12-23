// For tidying up after the real change has been saved. It is too late to answer with
// an error then, so a failure is only logged.
export async function tidyUp(task) {
  try {
    await task();
  } catch (error) {
    console.error(error);
  }
}
