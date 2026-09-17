// Camada de compatibilidade para páginas antigas. A implementação central fica
// em assets/js/core/supabase-client.js.
async function checkAuth() {
    try {
        const user = await Health365Auth.currentUser();
        return { user, error: null };
    } catch (error) {
        return { user: null, error };
    }
}

async function logout() {
    try {
        await Health365Auth.signOut();
        return { error: null };
    } catch (error) {
        return { error };
    }
}

async function getCurrentUser() {
    return Health365Auth.currentUser();
}
