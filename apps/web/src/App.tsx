
import { useEffect, useState } from 'react'
import './App.css'

const API_BASE_URL = 'http://localhost:4000'

type Restaurant = {
  id: string
  name: string
  cuisine: string
  rating: string
  is_open: boolean
  price_band: number
}

type RestaurantResponse = {
  success: boolean
  count: number
  restaurants: Restaurant[]
}
type AuthUser = {
  id: number
  name: string
  email: string
}

type AuthResponse = {
  success: boolean
  message: string
  user?: AuthUser
  token?: string
}
type CartItem = {
  id: number
  dishId: string
  dishName: string
  price: number
  quantity: number
  itemTotal: number
}

type CartResponse = {
  success: boolean
  message?: string
  cartId?: number
  restaurant?: string
  items: CartItem[]
  subtotal: number
}
type PreviewItem = {
  dishId: string
  dishName: string
  price: number
  quantity: number
  lineTotal: number
}

type OrderPreview = {
  previewId: string
  restaurant: string
  items: PreviewItem[]
  distanceKm: number
  subtotal: number
  deliveryFee: number
  total: number
  estimatedDeliveryMinutes: number
  requiresConfirmation: boolean
  expiresInMinutes: number
}

type PreviewResponse = {
  success: boolean
  message: string
  previewId: string
  restaurant: string
  items: PreviewItem[]
  distanceKm: number
  subtotal: number
  deliveryFee: number
  total: number
  estimatedDeliveryMinutes: number
  requiresConfirmation: boolean
  expiresInMinutes: number
}
type ConfirmationResponse = {
  success: boolean
  message: string
  confirmationId: string
  previewId: string
  total?: number
  expiresInMinutes: number
}

type PlaceOrderResponse = {
  success: boolean
  message: string
  order: {
    orderId: number | string
    status: string
    total: number
    createdAt: string
    estimatedDeliveryMinutes: number
  }
}
type OrderHistoryItem = {
  dishName: string
  price: number
  quantity: number
  lineTotal: number
}

type OrderHistory = {
  order_id: number | string
  status: string
  total: number
  created_at: string
  estimated_delivery_minutes: number
  restaurant: string
  items: OrderHistoryItem[]
}

type TrackedOrder = {
  orderId: number | string
  status: string
  restaurant: {
    id: number | string
    name: string
    city: string
  }
  items: {
    dishId: string
    dishName: string
    unitPrice: number
    quantity: number
    lineTotal: number
  }[]
  subtotal: number
  deliveryFee: number
  total: number
  deliveryAddress: string
  estimatedDeliveryMinutes: number
  createdAt: string
  updatedAt: string
}

type MenuDish = {
  id: string
  name: string
  veg_type: 'veg' | 'egg' | 'nonveg'
  jain_friendly: boolean
  spice_level: number
  allergens: string[]
  price: number
  prep_minutes: number
  rating: string
}

type MenuResponse = {
  success: boolean
  restaurant: {
    id: string
    name: string
    is_open: boolean
  }
  dishes: MenuDish[]
}
const suggestions = [
  'Find vegetarian restaurants in Pune',
  'Show me popular South Indian dishes',
  'Find Jain-friendly food',
  'What can I order under ₹200?',
]

function App() {
  const [showAuth, setShowAuth] = useState(false)
  const [showAccountMenu, setShowAccountMenu] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [cartItems, setCartItems] = useState<CartItem[]>([])
const [cartSubtotal, setCartSubtotal] = useState(0)
const [cartRestaurant, setCartRestaurant] = useState('')
const [cartLoading, setCartLoading] = useState(false)
const [deliveryAddress, setDeliveryAddress] = useState('')
const [deliveryLatitude, setDeliveryLatitude] = useState<number | null>(null)
const [deliveryLongitude, setDeliveryLongitude] = useState<number | null>(null)

const [orderPreview, setOrderPreview] = useState<OrderPreview | null>(null)
const [previewLoading, setPreviewLoading] = useState(false)
const [checkoutError, setCheckoutError] = useState('')
const [confirmationId, setConfirmationId] = useState<string | null>(null)
const [confirmationLoading, setConfirmationLoading] = useState(false)
const [placingOrder, setPlacingOrder] = useState(false)
const [placedOrder, setPlacedOrder] = useState<PlaceOrderResponse['order'] | null>(null)
const [showOrders, setShowOrders] = useState(false)
const [orderHistory, setOrderHistory] = useState<OrderHistory[]>([])
const [ordersLoading, setOrdersLoading] = useState(false)
const [ordersError, setOrdersError] = useState('')
const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null)
const [trackingLoading, setTrackingLoading] = useState(false)
const [trackingOrderId, setTrackingOrderId] = useState<number | string | null>(null)
const [trackingError, setTrackingError] = useState('')
const [cancellingOrderId, setCancellingOrderId] = useState<number | string | null>(null)
const [cancelError, setCancelError] = useState('')
const [cancelMessage, setCancelMessage] = useState('')
const [selectedRestaurant, setSelectedRestaurant] = useState('')
const [menuDishes, setMenuDishes] = useState<MenuDish[]>([])
const [menuLoading, setMenuLoading] = useState(false)
const [menuError, setMenuError] = useState('')
const [addingDishId, setAddingDishId] = useState<string | null>(null)
  const [authToken, setAuthToken] = useState<string | null>(
    () => sessionStorage.getItem('twiggy_token')
  )
  useEffect(() => {
    if (!authToken) return
  
    const restoreSession = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/auth/profile`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        )
  
        if (!response.ok) {
          sessionStorage.removeItem('twiggy_token')
          setAuthToken(null)
          return
        }
  
        const data = await response.json()
        if (data.success && data.user) {
          setCurrentUser(data.user)
        }
      } catch {
        console.error('Unable to restore the login session.')
      }
    }
  
    restoreSession()
  }, [authToken])
  useEffect(() => {
    if (!authToken) {
      setCartItems([])
      setCartSubtotal(0)
      setCartRestaurant('')
      return
    }
  
    const fetchCart = async () => {
      setCartLoading(true)
  
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/cart`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        )
  
        if (!response.ok) {
          throw new Error('Unable to load your cart.')
        }
  
        const data: CartResponse = await response.json()
  
        if (data.success) {
          setCartItems(data.items)
          setCartSubtotal(data.subtotal)
          setCartRestaurant(data.restaurant ?? '')
        }
      } catch (error) {
        console.error('Cart loading error:', error)
      } finally {
        setCartLoading(false)
      }
    }
  
    fetchCart()
  }, [authToken])
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loadingRestaurants, setLoadingRestaurants] = useState(true)
  const [restaurantError, setRestaurantError] = useState('')

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/restaurants?city=Pune`
        )

        if (!response.ok) {
          throw new Error('Unable to load restaurants.')
        }

        const data: RestaurantResponse = await response.json()

        if (!data.success) {
          throw new Error('Restaurant data could not be loaded.')
        }

        setRestaurants(data.restaurants)
      } catch (error) {
        setRestaurantError(
          error instanceof Error
            ? error.message
            : 'Something went wrong.'
        )
      } finally {
        setLoadingRestaurants(false)
      }
    }

    fetchRestaurants()
  }, [])
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('All')
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([
    {
      sender: 'genie',
      text: 'Namaste! 👋 I’m Genie, your food companion. Tell me what you’re craving today, and I’ll help you find something delicious.',
    },
  ])
  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  )

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const matchesSearch = `${restaurant.name} ${restaurant.cuisine}`
      .toLowerCase()
      .includes(search.toLowerCase())

    const matchesCategory =
      activeCategory === 'All' ||
      restaurant.cuisine.toLowerCase().includes(activeCategory.toLowerCase())

    return matchesSearch && matchesCategory
  })

  const sendMessage = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
  
    setMessages((previous) => [
      ...previous,
      { sender: 'user', text: trimmed },
    ])
  
    setMessage('')
  
    try {
      const response = await fetch('http://localhost:3001/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: trimmed,
        }),
      })
  
      const data = await response.json()
  
      if (!response.ok) {
        throw new Error(data.message || 'Genie could not respond.')
      }
  
      setMessages((previous) => [
        ...previous,
        { sender: 'genie', text: data.reply },
      ])
    } catch (error) {
      setMessages((previous) => [
        ...previous,
        {
          sender: 'genie',
          text:
            error instanceof Error
              ? error.message
              : 'Something went wrong. Please try again.',
        },
      ])
    }
  }
  
  const handleViewMenu = async (restaurant: Restaurant) => {
    setSelectedRestaurant(restaurant.id)
    setMenuDishes([])
    setMenuError('')
    setMenuLoading(true)
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/restaurants/${restaurant.id}/menu`
      )
  
      const data: MenuResponse = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error('Unable to load restaurant menu.')
      }
  
      setMenuDishes(data.dishes)
    } catch (error) {
      setMenuError(
        error instanceof Error
          ? error.message
          : 'Something went wrong while loading the menu.'
      )
    } finally {
      setMenuLoading(false)
    }
  }
  const handleGetDeliveryLocation = () => {
    setCheckoutError('')
  
    if (!navigator.geolocation) {
      setCheckoutError('Location is not supported by your browser.')
      return
    }
  
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDeliveryLatitude(position.coords.latitude)
        setDeliveryLongitude(position.coords.longitude)
  
        setCheckoutError('')
        alert('Delivery location captured successfully!')
      },
      (error) => {
        setCheckoutError(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission denied. Please allow location access.'
            : 'Unable to get your location. Please try again.'
        )
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    )
  }
  const handleCreateOrderPreview = async () => {
    setCheckoutError('')
    setOrderPreview(null)
  
    if (!authToken) {
      setCheckoutError('Please login before checkout.')
      return
    }
  
    if (cartItems.length === 0) {
      setCheckoutError('Your basket is empty.')
      return
    }
  
    if (deliveryAddress.trim().length < 10) {
      setCheckoutError('Please enter a complete delivery address.')
      return
    }
  
    if (deliveryLatitude === null || deliveryLongitude === null) {
      setCheckoutError('Please capture your delivery location first.')
      return
    }
  
    setPreviewLoading(true)
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders/preview`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            deliveryAddress: deliveryAddress.trim(),
            deliveryLatitude,
            deliveryLongitude,
          }),
        }
      )
  
      const data: PreviewResponse = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to create order preview.')
      }
  
      setOrderPreview(data)
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : 'Something went wrong.'
      )
    } finally {
      setPreviewLoading(false)
    }
  }
  const handleSubmitOrder = async (activeConfirmationId?: string) => {
    if (!authToken || !orderPreview) {
      setCheckoutError('Please login and create an order preview first.')
      return
    }
  
    setPlacingOrder(true)
    setCheckoutError('')
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders/${orderPreview.previewId}/place`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(
            activeConfirmationId
              ? { confirmationId: activeConfirmationId }
              : {}
          ),
        }
      )
  
      const data: PlaceOrderResponse = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to place order.')
      }
  
      setPlacedOrder(data.order)
      setCartItems([])
      setCartSubtotal(0)
      setCartRestaurant('')
      setOrderPreview(null)
      setConfirmationId(null)
    } catch (error) {
      setCheckoutError(
        error instanceof Error ? error.message : 'Something went wrong.'
      )
    } finally {
      setPlacingOrder(false)
    }
  }
  const handleFetchOrderHistory = async () => {
    const token = sessionStorage.getItem('twiggy_token')
  
    if (!token) {
      setOrdersError('Please login to view your orders.')
      setShowOrders(true)
      return
    }
  
    setOrdersLoading(true)
    setOrdersError('')
    setShowOrders(true)
  
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
  
      const data = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to fetch order history')
      }
  
      setOrderHistory(data.orders)
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setOrdersLoading(false)
    }
  }
  const handleTrackOrder = async (orderId: number | string) => {
    const token = sessionStorage.getItem('twiggy_token')
  
    if (!token) {
      setTrackingError('Please login to track your order.')
      return
    }
  
    setTrackingOrderId(orderId)
    setTrackingLoading(true)
    setTrackingError('')
    setTrackedOrder(null)
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders/${orderId}/track`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )
  
      const data = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to track order')
      }
  
      setTrackedOrder(data.order)
    } catch (error) {
      setTrackingError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setTrackingLoading(false)
      setTrackingOrderId(null)
    }
  }

  const handleCancelOrder = async (orderId: number | string) => {
    const confirmed = window.confirm(
      `Are you sure you want to cancel Order #${orderId}?`
    )
  
    if (!confirmed) return
  
    const token = sessionStorage.getItem('twiggy_token')
  
    if (!token) {
      setCancelError('Please login to cancel your order.')
      return
    }
  
    setCancellingOrderId(orderId)
    setCancelError('')
    setCancelMessage('')
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders/${orderId}/cancel`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )
  
      const data = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to cancel order')
      }
  
      setCancelMessage(`Order #${orderId} cancelled successfully.`)
  
      setOrderHistory((previousOrders) =>
        previousOrders.map((order) =>
          order.order_id === orderId
            ? { ...order, status: 'cancelled' }
            : order
        )
      )
  
      if (trackedOrder?.orderId === orderId) {
        setTrackedOrder({
          ...trackedOrder,
          status: 'cancelled',
        })
      }
    } catch (error) {
      setCancelError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setCancellingOrderId(null)
    }
  }

  const handleRequestOrderConfirmation = async () => {
    if (!authToken || !orderPreview) {
      setCheckoutError('Please create an order preview first.')
      return
    }
  
    setConfirmationLoading(true)
    setCheckoutError('')
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders/${orderPreview.previewId}/confirm`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      )
  
      const data: ConfirmationResponse = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to generate confirmation.')
      }
  
      setConfirmationId(data.confirmationId)
    } catch (error) {
      setCheckoutError(
        error instanceof Error ? error.message : 'Something went wrong.'
      )
    } finally {
      setConfirmationLoading(false)
    }
  }
  const handleAddToCart = async (dish: MenuDish) => {
    if (!authToken) {
      alert('Please login to add items to your cart.')
      return
    }
  
    setAddingDishId(dish.id)
  
    try {
      // Add the selected dish to the user's cart
      const response = await fetch(
        `${API_BASE_URL}/api/cart/items`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            dishId: dish.id,
            quantity: 1,
          }),
        }
      )
  
      const data = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to add item to cart.')
      }
  
      // Refresh the cart with the latest backend data
      const cartResponse = await fetch(
        `${API_BASE_URL}/api/cart`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      )
  
      const cartData: CartResponse = await cartResponse.json()
  
      if (!cartResponse.ok || !cartData.success) {
        throw new Error('Item added, but unable to refresh your cart.')
      }
  
      setCartItems(cartData.items)
      setCartSubtotal(cartData.subtotal)
      setCartRestaurant(cartData.restaurant ?? '')
  
      alert(`${dish.name} added to your cart!`)
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : 'Something went wrong.'
      )
    } finally {
      setAddingDishId(null)
    }
  }
  const handleUpdateCartQuantity = async (
    dishId: string,
    quantity: number
  ) => {
    if (!authToken) return
  
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/cart/items/${dishId}`,
        {
          method: quantity <= 0 ? 'DELETE' : 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          ...(quantity > 0 && {
            body: JSON.stringify({ quantity }),
          }),
        }
      )
  
      const data = await response.json()
  
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to update cart.')
      }
  
      const cartResponse = await fetch(
        `${API_BASE_URL}/api/cart`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      )
  
      const cartData: CartResponse = await cartResponse.json()
  
      if (!cartResponse.ok || !cartData.success) {
        throw new Error('Unable to refresh your cart.')
      }
  
      setCartItems(cartData.items)
      setCartSubtotal(cartData.subtotal)
      setCartRestaurant(cartData.restaurant ?? '')
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : 'Something went wrong.'
      )
    }
  }

    const handleAuthSubmit = async (
      event: React.FormEvent<HTMLFormElement>
    ) => {
      event.preventDefault()
  
      setAuthError('')
      setAuthSuccess('')
  
      if (authMode === 'register' && authName.trim().length < 2) {
        setAuthError('Please enter your name (at least 2 characters).')
        return
      }
  
      if (authPassword.length < 8 && authMode === 'register') {
        setAuthError('Password must contain at least 8 characters.')
        return
      }
  
      setAuthLoading(true)
  
      try {
        const endpoint =
          authMode === 'register' ? 'register' : 'login'
  
        const payload =
          authMode === 'register'
            ? {
                name: authName.trim(),
                email: authEmail.trim(),
                password: authPassword,
              }
            : {
                email: authEmail.trim(),
                password: authPassword,
              }
  
        const response = await fetch(
          `${API_BASE_URL}/api/auth/${endpoint}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          }
        )
  
        const data: AuthResponse = await response.json()
  
        if (!response.ok || !data.success || !data.token || !data.user) {
          throw new Error(data.message || 'Authentication failed.')
        }
  
        sessionStorage.setItem('twiggy_token', data.token)
        setAuthToken(data.token)
        setCurrentUser(data.user)
        setAuthSuccess(data.message)
        setShowAuth(false)
  
        setAuthName('')
        setAuthEmail('')
        setAuthPassword('')
      } catch (error) {
        setAuthError(
          error instanceof Error
            ? error.message
            : 'Something went wrong. Please try again.'
        )
      } finally {
        setAuthLoading(false)
      }
    }
    return(
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark">T</span>
          <span>
            <strong>twiggy<span>genie</span></strong>
            <small>YOUR FOOD, YOUR WAY</small>
          </span>
        </a>

        <div className="location">
          <span className="location-icon">⌖</span>
          <span>
            <small>DELIVERING TO</small>
            <strong>Pune, Maharashtra⌄</strong>
          </span>
        </div>

        <nav className="top-actions">
          <button className="nav-button">♡ <span>Offers</span></button>
          <button
  className="nav-button"
  onClick={handleFetchOrderHistory}
>
  ◷ <span>Orders</span>
</button>
          <button className="cart-button">🛒 Cart <b>{cartCount}</b></button>
          <button
  className="profile-button"
  onClick={() => {
    if (currentUser) {
      setShowAccountMenu(!showAccountMenu)
      return
    }
  
    setAuthError('')
    setAuthSuccess('')
    setAuthMode('login')
    setShowAuth(true)
  }}
  title={currentUser ? currentUser.name : 'Login or Register'}
>
  {currentUser ? currentUser.name.charAt(0).toUpperCase() : 'P'}
</button>
        </nav>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span /> YOUR PERSONAL FOOD ASSISTANT</div>
            <h1>Good food.<br /><span>Great mood.</span></h1>
            <p>Discover delicious food around you. Just tell Genie what you're craving!</p>
            <button
              className="hero-cta"
              onClick={() => document.getElementById('genie-chat')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Chat with Genie <span>↗</span>
            </button>
          </div>

          <div className="hero-art">
            <div className="hero-circle">
              <div className="food-plate">🍜</div>
            </div>
            <div className="floating-tag tag-one">✨ Fresh & tasty</div>
            <div className="floating-tag tag-two">❤️ Made for you</div>
            <span className="hero-spark spark-one">✦</span>
            <span className="hero-spark spark-two">✧</span>
          </div>
        </section>

        <section className="content-grid">
          <div className="main-column">
            <section className="section-block" id="restaurants">
              <div className="section-heading">
                <div>
                  <span className="section-kicker">EXPLORE NEAR YOU</span>
                  <h2>Restaurants you'll love</h2>
                </div>
                <span className="result-count">{filteredRestaurants.length} places</span>
              </div>

              <div className="search-box">
                <span>⌕</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search restaurants or cuisines..."
                />
                {search && (
                  <button onClick={() => setSearch('')}>Clear</button>
                )}
              </div>

              <div className="category-list">
                {['All', 'Street Food', 'South Indian', 'North Indian', 'Cafe'].map((category) => (
                  <button
                    key={category}
                    className={activeCategory === category ? 'category active' : 'category'}
                    onClick={() => setActiveCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>

              {loadingRestaurants && (
  <p className="empty-state">Loading restaurants...</p>
)}

{restaurantError && (
  <p className="empty-state">{restaurantError}</p>
)}

{!loadingRestaurants && !restaurantError && (
  <div className="restaurant-grid">
    {filteredRestaurants.map((restaurant) => (
      <article className="restaurant-card" key={restaurant.id}>
        <div
          className="restaurant-image"
          style={{
            background:
              restaurant.cuisine === 'South Indian'
                ? '#fff1df'
                : restaurant.cuisine === 'North Indian'
                  ? '#fce8e7'
                  : restaurant.cuisine === 'Street Food'
                    ? '#fff0dc'
                    : '#e7f5e9',
          }}
        >
          <span>
            {restaurant.cuisine === 'South Indian'
              ? '🥞'
              : restaurant.cuisine === 'North Indian'
                ? '🍛'
                : restaurant.cuisine === 'Street Food'
                  ? '🥙'
                  : restaurant.cuisine === 'Desserts'
                    ? '🍰'
                    : '🍽️'}
          </span>
          <span className="restaurant-rating">
            ★ {restaurant.rating}
          </span>
        </div>

        <div className="restaurant-info">
          <h3>{restaurant.name}</h3>
          <p>{restaurant.cuisine}</p>

          <div className="restaurant-meta">
            <span>
              {restaurant.is_open ? '● Open' : '● Closed'}
            </span>
            <span>
              {restaurant.price_band === 1
                ? 'Budget'
                : restaurant.price_band === 2
                  ? 'Moderate'
                  : 'Premium'}
            </span>
          </div>
        </div>

        <button
          className="view-menu"
          disabled={!restaurant.is_open}
          onClick={() => handleViewMenu(restaurant)}
        >
          {restaurant.is_open ? 'Ask Genie for menu ↗' : 'Currently closed'}
        </button>
      </article>
    ))}

    {filteredRestaurants.length === 0 && (
      <p className="empty-state">
        No matching restaurants found. Try another search.
      </p>
    )}
  </div>
)}
         
         </section>

{selectedRestaurant && (
  <section className="menu-panel">
    <div className="section-heading">
      <div>
        <span className="section-kicker">FRESHLY PREPARED</span>
        <h2>Restaurant Menu</h2>
      </div>
      <button
        className="browse-button"
        onClick={() => {
          setSelectedRestaurant('')
          setMenuDishes([])
          setMenuError('')
        }}
      >
        Close Menu ✕
      </button>
    </div>

    {menuLoading && <p>Loading menu...</p>}

    {menuError && (
      <p className="empty-state">{menuError}</p>
    )}

    {!menuLoading && !menuError && (
      <div className="menu-grid">
        {menuDishes.map((dish) => (
          <article className="menu-card" key={dish.id}>
            <div className="menu-card-info">
              <span>
                {dish.veg_type === 'veg'
                  ? '🟢 Veg'
                  : dish.veg_type === 'egg'
                    ? '🟡 Egg'
                    : '🔴 Non-veg'}
              </span>

              <h3>{dish.name}</h3>
              <strong>₹{dish.price}</strong>

              <p>
                ★ {dish.rating} · {dish.prep_minutes} min
              </p>

              <p>
                {dish.jain_friendly ? 'Jain friendly' : 'Not Jain friendly'}
              </p>

              <p>
                Allergens: {dish.allergens.length
                  ? dish.allergens.join(', ')
                  : 'None listed'}
              </p>
            </div>

            <button
              className="view-menu"
              disabled={!authToken || addingDishId === dish.id}
              onClick={() => handleAddToCart(dish)}
            >
              {!authToken
                ? 'Login to add'
                : addingDishId === dish.id
                  ? 'Adding...'
                  : 'Add to Cart +'}
            </button>
          </article>
        ))}
      </div>
    )}
  </section>
)}

<section className="genie-panel" id="genie-chat">

              <div className="chat-heading">
                <div className="genie-avatar">✦</div>
                <div>
                  <span className="section-kicker">YOUR SMART FOOD COMPANION</span>
                  <h2>Chat with Genie</h2>
                  <span className="online-dot">● Ready to help</span>
                </div>
                <span className="ai-label">✧ AI POWERED</span>
              </div>

              <div className="chat-messages">
                {messages.map((item, index) => (
                  <div className={`message-row ${item.sender}`} key={index}>
                    {item.sender === 'genie' && <span className="mini-avatar">✦</span>}
                    <div className="message-bubble">{item.text}</div>
                  </div>
                ))}
              </div>

              <div className="suggestion-area">
                <span>TRY ASKING</span>
                <div className="suggestion-list">
                  {suggestions.map((suggestion) => (
                    <button key={suggestion} onClick={() => sendMessage(suggestion)}>
                      {suggestion} ↗
                    </button>
                  ))}
                </div>
              </div>

              <form
                className="chat-input"
                onSubmit={(event) => {
                  event.preventDefault()
                  sendMessage(message)
                }}
              >
                <input
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Tell Genie what you're craving..."
                />
                <button type="submit" disabled={!message.trim()}>Send ↗</button>
              </form>
              <p className="chat-disclaimer">Genie is here to help. Always review your order before confirming.</p>
            </section>
          </div>

          <aside className="sidebar">
           
  <section className="cart-panel">
  <div className="sidebar-heading">
    <h2>Your basket</h2>
    <span>🛒 {cartItems.reduce((total, item) => total + item.quantity, 0)} items</span>
  </div>

  {cartLoading ? (
    <p>Loading your basket...</p>
  ) : cartItems.length === 0 ? (
    <>
      <div className="cart-empty-art">🥡</div>
      <h3>Your basket is waiting!</h3>
      <p>Discover something delicious and add it to your basket.</p>

      <button
        className="browse-button"
        onClick={() =>
          document.getElementById('restaurants')?.scrollIntoView({
            behavior: 'smooth',
          })
        }
      >
        Explore restaurants ↗
      </button>
    </>
  ) : (
    <>
      {cartRestaurant && (
        <h3 className="cart-restaurant">{cartRestaurant}</h3>
      )}

<div className="cart-items">
  {cartItems.map((item) => (
    <div className="cart-item" key={item.id}>
      <div>
        <h4>{item.dishName}</h4>

        <p>₹{item.price} × {item.quantity}</p>

        <div className="quantity-controls">
          <button
            onClick={() =>
              handleUpdateCartQuantity(
                item.dishId,
                item.quantity - 1
              )
            }
          >
            −
          </button>

          <span>{item.quantity}</span>

          <button
            disabled={item.quantity >= 20}
            onClick={() =>
              handleUpdateCartQuantity(
                item.dishId,
                item.quantity + 1
              )
            }
          >
            +
          </button>

          <button
            className="remove-item"
            onClick={() =>
              handleUpdateCartQuantity(item.dishId, 0)
            }
          >
            Remove
          </button>
        </div>
      </div>

      <strong>₹{item.itemTotal}</strong>
    </div>
  ))}
</div>
<div className="checkout-section">
  <h3>Delivery Details</h3>

  <textarea
    placeholder="Enter your complete delivery address..."
    value={deliveryAddress}
    onChange={(e) => setDeliveryAddress(e.target.value)}
    rows={3}
  />

  <button
    className="browse-button"
    onClick={handleGetDeliveryLocation}
  >
    📍 Get My Location
  </button>

  {deliveryLatitude !== null && deliveryLongitude !== null && (
    <p>✓ Delivery location captured</p>
  )}

  {checkoutError && (
    <p className="empty-state">{checkoutError}</p>
  )}

  <button
    className="view-menu"
    disabled={previewLoading || cartItems.length === 0}
    onClick={handleCreateOrderPreview}
  >
    {previewLoading ? 'Preparing Preview...' : 'Preview Order →'}
  </button>

  {orderPreview && (
  <div className="order-preview">
    <h3>Order Preview</h3>

    <p>Restaurant: {orderPreview.restaurant}</p>
    <p>Distance: {orderPreview.distanceKm} km</p>
    <p>
      Estimated delivery: {orderPreview.estimatedDeliveryMinutes} minutes
    </p>
    <p>Subtotal: ₹{orderPreview.subtotal}</p>
    <p>Delivery fee: ₹{orderPreview.deliveryFee}</p>

    <h3>Total: ₹{orderPreview.total}</h3>

    {orderPreview.requiresConfirmation && (
      <p>
        Additional confirmation is required because your order exceeds ₹2,000.
      </p>
    )}

    {orderPreview.total <= 2000 && (
      <button
        className="view-menu"
        disabled={placingOrder}
        onClick={() => handleSubmitOrder()}
      >
        {placingOrder ? 'Placing Order...' : 'Place Order'}
      </button>
    )}

    {orderPreview.total > 2000 && !confirmationId && (
      <button
        className="view-menu"
        disabled={confirmationLoading}
        onClick={handleRequestOrderConfirmation}
      >
        {confirmationLoading
          ? 'Preparing Confirmation...'
          : 'Request Order Confirmation'}
      </button>
    )}

    {orderPreview.total > 2000 && confirmationId && (
      <div>
        <p>Confirmation generated. It expires in 5 minutes.</p>

        <button
          className="view-menu"
          disabled={placingOrder}
          onClick={() => handleSubmitOrder(confirmationId)}
        >
          {placingOrder ? 'Placing Order...' : 'Confirm and Place Order'}
        </button>
      </div>
    )}
  </div>
)}
  <div className="cart-summary">
    <div>
      <span>Subtotal</span>
      <strong>₹{cartSubtotal.toLocaleString('en-IN')}</strong>
    </div>

    <div>
      <span>Delivery fee</span>
      <strong>Calculated at preview</strong>
    </div>

    <div className="cart-total">
      <span>Current subtotal</span>
      <strong>₹{cartSubtotal.toLocaleString('en-IN')}</strong>
    </div>

    <p>
      {currentUser
        ? 'Your basket is synced with your account.'
        : 'Login to view your saved basket.'}
        </p>
    </div>

  </div>

</>

)}

</section>

{showOrders && (
  <section className="order-preview">
    <h2>My Orders</h2>

    <button
      className="view-menu"
      onClick={() => setShowOrders(false)}
    >
      Close
    </button>

    {ordersLoading && <p>Loading your orders...</p>}

    {ordersError && <p>{ordersError}</p>}

    {cancelMessage && (
  <p style={{ color: 'green' }}>{cancelMessage}</p>
)}

{cancelError && (
  <p style={{ color: 'red' }}>{cancelError}</p>
)}

    {!ordersLoading && !ordersError && orderHistory.length === 0 && (
      <p>You haven't placed any orders yet.</p>
    )}

    {!ordersLoading && orderHistory.map((order) => (
      <div key={order.order_id} className="order-preview">
        <h3>{order.restaurant}</h3>
        <p>Order ID: #{order.order_id}</p>
        <p>Status: {order.status}</p>
        <button
  type="button"
  className="view-menu"
  onClick={() => handleTrackOrder(order.order_id)}
  disabled={trackingOrderId !== null}
>
  {trackingOrderId === order.order_id ? 'Loading...' : 'Track Order'}
</button>
{['placed', 'confirmed'].includes(order.status) && (
  <button
    type="button"
    className="view-menu"
    onClick={() => handleCancelOrder(order.order_id)}
    disabled={cancellingOrderId !== null}
  >
    {cancellingOrderId === order.order_id
      ? 'Cancelling...'
      : 'Cancel Order'}
  </button>
)}
        <p>Total: ₹{order.total}</p>
        <p>
          Estimated Delivery: {order.estimated_delivery_minutes} minutes
        </p>
        <p>
          Date: {new Date(order.created_at).toLocaleString()}
        </p>

        <h4>Items</h4>

        {order.items.map((item, index) => (
          <p key={`${order.order_id}-${index}`}>
            {item.dishName} × {item.quantity} — ₹{item.lineTotal}
          </p>
        ))}
      </div>
    ))}
  </section>
)}

{placedOrder && (
  <div className="order-preview">
    <h3>✓ Order Placed Successfully!</h3>
    <p>Order ID: #{placedOrder.orderId}</p>
    <p>Status: {placedOrder.status}</p>
    <p>Total: ₹{placedOrder.total}</p>
    <p>
      Estimated Delivery: {placedOrder.estimatedDeliveryMinutes} minutes
    </p>
    <p>Thank you for ordering with Twiggy Genie!</p>
  </div>
)}

{trackingLoading && (
  <div className="order-preview">
    <p>Loading tracking details...</p>
  </div>
)}

{trackingError && (
  <div className="order-preview">
    <p>{trackingError}</p>
  </div>
)}

{trackedOrder && (
  <div className="order-preview">
    <h2>Order Tracking</h2>

    <h3>{trackedOrder.restaurant.name}</h3>

    <p>Order ID: #{trackedOrder.orderId}</p>
    <p>Status: {trackedOrder.status}</p>
    {trackedOrder.status === 'cancelled' ? (
  <div className="order-timeline">
    <p>✓ Order Placed</p>
    <p style={{ color: 'red' }}>✕ Order Cancelled</p>
  </div>
) : (
  <div className="order-timeline">
    <p>✓ Order Placed</p>
    <p>◷ Waiting for restaurant confirmation</p>
  </div>
)}
    <p>Total: ₹{trackedOrder.total}</p>

    <p>
      Estimated Delivery: {trackedOrder.estimatedDeliveryMinutes} minutes
    </p>

    <p>Delivery Address: {trackedOrder.deliveryAddress}</p>

    <h4>Ordered Items</h4>

    {trackedOrder.items.map((item) => (
      <p key={item.dishId}>
        {item.dishName} × {item.quantity} — ₹{item.lineTotal}
      </p>
    ))}

    <button
      className="view-menu"
      onClick={() => setTrackedOrder(null)}
    >
      Close Tracking
    </button>
  </div>
)}

<section className="safety-card">

              <div className="safety-icon">♡</div>
              <h3>Food safety matters</h3>
              <p>Tell Genie about allergies and dietary preferences before choosing your meal.</p>
              <span>YOUR WELLBEING FIRST</span>
            </section>

            <section className="help-card">
              <span>NEED A HAND?</span>
              <h3>Genie has your back.</h3>
              <p>From cravings to delivery updates, just ask.</p>
            </section>
          </aside>
        </section>
      </main>
      {showAccountMenu && currentUser && (
  <div className="account-menu">
    <h3>{currentUser.name}</h3>
    <p>{currentUser.email}</p>

    <button
      onClick={() => {
        sessionStorage.removeItem('twiggy_token')
        setAuthToken(null)
        setCurrentUser(null)
        setShowAccountMenu(false)
      }}
    >
      Logout
    </button>
  </div>
)}
      {showAuth && (
        <div className="auth-overlay">
          <section className="auth-modal">
            <button
              className="auth-close"
              onClick={() => setShowAuth(false)}
              aria-label="Close authentication"
            >
              ×
            </button>

            <div className="genie-avatar">✦</div>

            <h2>
              {authMode === 'login'
                ? 'Welcome back!'
                : 'Create your account'}
            </h2>

            <p>
              {authMode === 'login'
                ? 'Login to continue with Twiggy Genie.'
                : 'Join Twiggy Genie and discover great food.'}
            </p>

            <div className="auth-tabs">
              <button
                className={authMode === 'login' ? 'active' : ''}
                onClick={() => {
                  setAuthMode('login')
                  setAuthError('')
                  setAuthSuccess('')
                }}
              >
                Login
              </button>

              <button
                className={authMode === 'register' ? 'active' : ''}
                onClick={() => {
                  setAuthMode('register')
                  setAuthError('')
                  setAuthSuccess('')
                }}
              >
                Register
              </button>
            </div>

            <form className="auth-form" onSubmit={handleAuthSubmit}>
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="Full name"
                  value={authName}
                  onChange={(event) => setAuthName(event.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                />
              )}

              <input
                type="email"
                placeholder="Email address"
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                maxLength={150}
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                minLength={authMode === 'register' ? 8 : 1}
                maxLength={72}
                required
              />

              {authError && (
                <p className="auth-error">{authError}</p>
              )}

              {authSuccess && (
                <p className="auth-success">{authSuccess}</p>
              )}

              <button type="submit" disabled={authLoading}>
                {authLoading
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Login'
                    : 'Create account'}
              </button>
            </form>

            <p className="auth-switch">
              {authMode === 'login'
                ? "Don't have an account?"
                : 'Already have an account?'}
              {' '}
              <button
                onClick={() => {
                  setAuthMode(
                    authMode === 'login' ? 'register' : 'login'
                  )
                  setAuthError('')
                  setAuthSuccess('')
                }}
              >
                {authMode === 'login' ? 'Register' : 'Login'}
              </button>
            </p>
          </section>
        </div>
      )}

      <footer>
        <span>© 2026 Twiggy Genie</span>
        <span>Made with ♥ for food lovers</span>
      </footer>
    </div>
  )
}

export default App
