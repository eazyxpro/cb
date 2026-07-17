-- Approve all three admin accounts
INSERT INTO public.profiles (id, email, status, created_at, updated_at)
SELECT id, email, 'approved', NOW(), NOW()
FROM auth.users 
WHERE email IN ('karabojosephmaledu@gmail.com', 'k4yddu@gmail.com', 'richforeverglobal@gmail.com')
ON CONFLICT(id) DO UPDATE 
SET status = 'approved', updated_at = NOW();

-- Grant admin role to all three
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'
FROM auth.users 
WHERE email IN ('karabojosephmaledu@gmail.com', 'k4yddu@gmail.com', 'richforeverglobal@gmail.com')
ON CONFLICT(user_id, role) DO NOTHING;

-- Verify all three are approved and have admin role
SELECT 
  u.email,
  p.status,
  array_agg(r.role) as roles
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.id
LEFT JOIN public.user_roles r ON u.id = r.user_id
WHERE u.email IN ('karabojosephmaledu@gmail.com', 'k4yddu@gmail.com', 'richforeverglobal@gmail.com')
GROUP BY u.id, u.email, p.status;
